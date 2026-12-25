# RBAC Flow Locking (Protected Parameter Mode)

In factory deployments, technicians should be able to adjust Wi-Fi credentials or setpoints without accidentally moving wires or deleting critical nodes.

---

## Security Architecture & Workflow

1. Click **`Lock Flow`** in the toolbar.
2. Set a 4-digit PIN. The lock digest is derived locally using salted SHA-256.
3. When locked:
   - Node dragging, deletion, and wire creation are completely disabled.
   - An amber protection banner appears above the canvas.
   - Whitelisted parameter fields (Wi-Fi SSID/password, MQTT topics, setpoint thresholds, timer intervals) remain editable.
4. Click **`Unlock Flow`** and enter the original PIN to restore full structural editing permissions.
