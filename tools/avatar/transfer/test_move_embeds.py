# Regression test for edit.move_embeds: a None prompt mask (Qwen's encode_prompt returns one when no padding was needed)
# must pass through instead of crashing (first Qwen run, 2026-11-30).   .venv/bin/python transfer/test_move_embeds.py
import os, sys, torch
sys.path.insert(0, os.path.dirname(__file__))
from edit import move_embeds
d = move_embeds({"prompt_embeds": torch.ones(2, 3), "prompt_embeds_mask": None}, "cpu")
assert d["prompt_embeds_mask"] is None and d["prompt_embeds"].shape == (2, 3)
print("move_embeds PASS")
