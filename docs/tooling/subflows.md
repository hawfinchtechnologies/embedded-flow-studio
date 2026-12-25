# Node Grouping & Subflows (`.esubflow`)

Manage complex graphs with 30+ nodes by grouping them into modular, reusable composite subflows.

---

## Workflow & Reversibility

1. Hold `Shift` and select two or more nodes on the canvas.
2. Click the floating **`Group into Subflow`** action bar.
3. The selected circuit is encapsulated into a single **`SubflowNode`**:
   - Boundary connections outside the selection automatically become dynamic input and output sockets.
   - Click **`Inspect`** to open an isolated drill-down canvas viewing the internal sub-circuit.
   - Click **`Ungroup`** at any time to expand the subflow back onto the main canvas with zero data loss.
4. **Zero-Overhead Codegen Flattening:** Before generating C++ firmware, the codegen engine recursively inlines all subflows back into elementary nodes, guaranteeing zero stack depth or memory penalty on the microcontroller.
