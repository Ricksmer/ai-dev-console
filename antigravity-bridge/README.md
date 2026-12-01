# GAEO Antigravity Pro Bridge (Google Cloud Always Free `e2-micro`)

Run the official `google-antigravity` Python SDK 24/7 on a **\$0/month Google Cloud Always Free VM** so your phone can use Antigravity Pro inside GAEO even when your laptop is off.

## 1. Create the \$0/month Google Cloud VM
In [Google Cloud Console → Compute Engine → VM instances](https://console.cloud.google.com/compute/instances):
- **Region:** `us-central1`, `us-west1`, or `us-east1` *(must be one of these 3 for Always Free)*
- **Machine type:** `e2-micro` (2 vCPU shared, 1 GB RAM)
- **Boot disk:** Ubuntu 24.04 LTS, **Standard persistent disk**, **30 GB** *(do NOT pick Balanced/SSD — Standard 30 GB is the Always Free tier)*
- **Firewall:** No public ports needed (Cloudflare Tunnel connects outbound over HTTPS!).

## 2. Install & Start the Bridge (SSH into the VM)
Click **SSH** in Google Cloud Console, then run:

```bash
git clone https://github.com/Ricksmer/ai-dev-console.git
cd ai-dev-console/antigravity-bridge
chmod +x setup-gcp.sh
./setup-gcp.sh
```

The script installs `google-antigravity`, generates your private `GAEO_BRIDGE_TOKEN`, and starts `gaeo-antigravity.service` 24/7.

## 3. Authenticate Antigravity Once on the VM
Run `agy` (or follow the Google login link shown in the terminal) to sign into your Pro account once. Because the VM has a persistent 30 GB disk, your session stays saved.

## 4. Connect to GAEO on Your Phone
1. Start a free HTTPS tunnel on the VM:
   ```bash
   cloudflared tunnel --url http://127.0.0.1:8787
   ```
   *(For a permanent URL that survives VM reboots, set up a free named tunnel in Cloudflare Zero Trust → Networks → Tunnels pointing to `http://127.0.0.1:8787`.)*
2. Open **GAEO → Settings → AI**:
   - Select **Antigravity Pro (GCP / PC Bridge)**
   - Paste your **Bridge URL** (`https://...`) and **Bridge Token**
   - Tap **Save**!
