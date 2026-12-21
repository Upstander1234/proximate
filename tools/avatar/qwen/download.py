from huggingface_hub import hf_hub_download, snapshot_download
snapshot_download("Qwen/Qwen-Image-Edit-2509", allow_patterns=["*.json","*.txt","tokenizer/*","processor/*","text_encoder/*","vae/*"])
hf_hub_download("QuantStack/Qwen-Image-Edit-2509-GGUF","Qwen-Image-Edit-2509-Q4_K_M.gguf")
hf_hub_download("lightx2v/Qwen-Image-Lightning","Qwen-Image-Edit-2509/Qwen-Image-Edit-2509-Lightning-8steps-V1.0-bf16.safetensors")
print("DOWNLOAD-DONE")
