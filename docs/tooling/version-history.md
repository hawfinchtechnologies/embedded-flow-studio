# Flow Diff & Version History (Time Machine)

Embedded Flow Studio automatically records a snapshot journal in `~/.config/embedded-studio/history/` every time a flow is saved.

---

## Capabilities & Workflow

1. Click **`History`** in the toolbar or press `Ctrl+H` (`Cmd+H` on macOS).
2. The left pane displays a chronological timeline of all saved revisions with node counts, targets, and labels.
3. The right pane displays a visual set-theoretic graph diff:
   - **`+N added`**: Newly created nodes and connections.
   - **`-N removed`**: Deleted nodes and severed connections.
   - **`~N modified`**: Changed pins, setpoints, or credentials.
4. Click **`Restore to Canvas`** to roll back your live workspace to any previous snapshot.
5. Click **`Export Snapshot`** to archive past revisions as standalone `.eflow` files.
