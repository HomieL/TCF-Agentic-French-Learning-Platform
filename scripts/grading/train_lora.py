"""
LoRA fine-tune of a small open model on the synthetic grading data (#52, docs/grading.md).

Input: data/training/grading-synth.v1.jsonl from `npm run synth` (chat examples in the exact prompt format of the
OpenAI-compatible provider: system ANALYZE_SMALL_SYSTEM, user buildSmallAnalyzePrompt, assistant target JSON).
Every example comes from the training 80% of items; the eval set (cases.synthetic.v1.json) is the other 20%.

The loss is on the assistant reply only. The prompt is rendered with the model's own chat template, thinking off,
exactly as the server renders it at inference (`--extra-body '{"chat_template_kwargs":{"enable_thinking":false}}'`).
A few items (by a hash of the item id, never a random draw) are held out of training to watch validation loss.

Output (not committed; large): <out>/adapter (LoRA weights), <out>/merged (base + adapter, servable by SGLang
or vLLM like any model), and <out>/run.json (settings, data counts, losses, timings).

  python scripts/grading/train_lora.py --base <path or HF id> --out <dir> [--epochs 3] [--lr 2e-4] [--rank 16]

Needs torch, transformers, datasets, peft, trl, and a GPU.
"""

import argparse
import hashlib
import json
import os
import platform
import time
from pathlib import Path

import torch
from datasets import Dataset
from peft import LoraConfig, PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer, set_seed
from trl import SFTConfig, SFTTrainer

REPO = Path(__file__).resolve().parents[2]


def item_bucket(item_id: str) -> int:
    """0..99 from the item id, stable across runs and machines."""
    return int(hashlib.sha256(item_id.encode("utf-8")).hexdigest()[:8], 16) % 100


def load_examples(path: Path, tok, val_percent: int):
    train, val = [], []
    for line in path.read_text(encoding="utf-8").splitlines():
        ex = json.loads(line)
        msgs = ex["messages"]
        assert [m["role"] for m in msgs] == ["system", "user", "assistant"], ex["meta"]["id"]
        prompt = tok.apply_chat_template(msgs[:2], tokenize=False, add_generation_prompt=True, enable_thinking=False)
        row = {"prompt": prompt, "completion": msgs[2]["content"], "item": ex["meta"]["itemId"], "id": ex["meta"]["id"]}
        (val if item_bucket(ex["meta"]["itemId"]) < val_percent else train).append(row)
    return train, val


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=str(REPO / "data/training/grading-synth.v1.jsonl"))
    ap.add_argument("--base", required=True, help="base model: local path or Hugging Face id")
    ap.add_argument("--base-name", default=None, help="name recorded in run.json (default: --base)")
    ap.add_argument("--out", required=True)
    ap.add_argument("--epochs", type=float, default=3)
    ap.add_argument("--lr", type=float, default=2e-4)
    ap.add_argument("--rank", type=int, default=16)
    ap.add_argument("--alpha", type=int, default=32)
    ap.add_argument("--dropout", type=float, default=0.05)
    ap.add_argument("--batch", type=int, default=4)
    ap.add_argument("--grad-accum", type=int, default=4)
    ap.add_argument("--max-length", type=int, default=1536)
    ap.add_argument("--val-percent", type=int, default=5)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--no-merge", action="store_true")
    args = ap.parse_args()

    set_seed(args.seed)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    tok = AutoTokenizer.from_pretrained(args.base)
    train_rows, val_rows = load_examples(Path(args.data), tok, args.val_percent)
    assert not ({r["item"] for r in train_rows} & {r["item"] for r in val_rows}), "an item is in both splits"
    print(f"train {len(train_rows)} examples, validation {len(val_rows)} (items held out by hash)")
    print("first completion:", train_rows[0]["completion"][:200])

    model = AutoModelForCausalLM.from_pretrained(args.base, dtype=torch.bfloat16, attn_implementation="sdpa")
    lora = LoraConfig(
        r=args.rank,
        lora_alpha=args.alpha,
        lora_dropout=args.dropout,
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
        task_type="CAUSAL_LM",
    )
    config = SFTConfig(
        output_dir=str(out / "checkpoints"),
        num_train_epochs=args.epochs,
        learning_rate=args.lr,
        lr_scheduler_type="cosine",
        warmup_ratio=0.05,
        per_device_train_batch_size=args.batch,
        per_device_eval_batch_size=args.batch,
        gradient_accumulation_steps=args.grad_accum,
        max_length=args.max_length,
        completion_only_loss=True,
        packing=False,
        bf16=True,
        logging_steps=5,
        eval_strategy="epoch",
        save_strategy="no",
        report_to="none",
        seed=args.seed,
        data_seed=args.seed,
    )
    cols = ["prompt", "completion"]
    trainer = SFTTrainer(
        model=model,
        args=config,
        train_dataset=Dataset.from_list([{k: r[k] for k in cols} for r in train_rows]),
        eval_dataset=Dataset.from_list([{k: r[k] for k in cols} for r in val_rows]) if val_rows else None,
        processing_class=tok,
        peft_config=lora,
    )
    trainable = sum(p.numel() for p in trainer.model.parameters() if p.requires_grad)
    total = sum(p.numel() for p in trainer.model.parameters())
    print(f"trainable parameters {trainable:,} of {total:,} ({100 * trainable / total:.2f}%)")

    started = time.time()
    result = trainer.train()
    train_seconds = time.time() - started
    final_eval = trainer.evaluate() if val_rows else {}
    log_history = trainer.state.log_history
    trainer.model.save_pretrained(out / "adapter")
    tok.save_pretrained(out / "adapter")

    merge_seconds = None
    if not args.no_merge:
        t = time.time()
        del trainer, model
        torch.cuda.empty_cache()
        base = AutoModelForCausalLM.from_pretrained(args.base, dtype=torch.bfloat16)
        merged = PeftModel.from_pretrained(base, out / "adapter").merge_and_unload()
        merged.save_pretrained(out / "merged", safe_serialization=True)
        tok.save_pretrained(out / "merged")
        merge_seconds = time.time() - t

    run = {
        "base": args.base_name or args.base,
        "data": os.path.relpath(args.data, REPO) if str(args.data).startswith(str(REPO)) else args.data,
        "data_sha256": hashlib.sha256(Path(args.data).read_bytes()).hexdigest(),
        "examples": {"train": len(train_rows), "validation": len(val_rows), "validation_items": sorted({r["item"] for r in val_rows})},
        "settings": {k: v for k, v in vars(args).items() if k not in ("data", "out", "base")},
        "lora_target_modules": list(lora.target_modules),
        "trainable_parameters": trainable,
        "train_metrics": result.metrics,
        "final_validation": final_eval,
        "log_history": log_history,
        "train_seconds": round(train_seconds, 1),
        "merge_seconds": round(merge_seconds, 1) if merge_seconds else None,
        "hardware": torch.cuda.get_device_name(0) if torch.cuda.is_available() else platform.processor(),
        "versions": {m.__name__: m.__version__ for m in (torch, __import__("transformers"), __import__("peft"), __import__("trl"))},
    }
    (out / "run.json").write_text(json.dumps(run, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: run[k] for k in ("train_metrics", "final_validation", "train_seconds")}, indent=2))


if __name__ == "__main__":
    main()
