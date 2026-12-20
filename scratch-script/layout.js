// Scratch and scratchblocks have different font metrics and notch heights.
// Reserve extra space for translated labels, nested inputs and control blocks.
export function arrangeScripts({project, view}, measure) {
  project.targets.forEach((target,index) => {
    const {roots} = view[index];
    if (roots.length < 2) return;
    const boxes = roots.map(({id}) => {
      const {width, height} = measure(target, id);
      return {id, width: Math.ceil(width * 1.4) + 120, height: Math.ceil(height * 1.3) + 96};
    });
    const area = boxes.reduce((sum,box) => sum + box.width * box.height, 0);
    const limit = Math.max(850, Math.sqrt(area * 0.8));
    let x = 48;
    let y = 48;
    let columnWidth = 0;
    for (const box of boxes) {
      if (columnWidth && y + box.height > limit) {
        x += columnWidth;
        columnWidth = 0;
        y = 48;
      }
      const root = target.blocks[box.id];
      if (Array.isArray(root)) {
        root[3] = x;
        root[4] = y;
      } else {
        root.x = x;
        root.y = y;
      }
      y += box.height;
      columnWidth = Math.max(columnWidth, box.width);
    }
  });
}
