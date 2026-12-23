export function createControls(world, onTap, container) {
  const canvas = world.renderer.domElement;
  const pointers = new Map();
  let start = null;
  let last = null;
  let moved = false;
  let pinchDistance = 0;
  const TAP_LIMIT = 8;

  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const pointerDown = (event) => {
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    const point = { x: event.clientX, y: event.clientY };
    pointers.set(event.pointerId, point);
    if (pointers.size === 1) {
      start = point;
      last = point;
      moved = false;
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDistance = distance(a, b);
      moved = true;
    }
  };
  const pointerMove = (event) => {
    if (!pointers.has(event.pointerId)) return;
    const point = { x: event.clientX, y: event.clientY };
    pointers.set(event.pointerId, point);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const nextDistance = distance(a, b);
      if (pinchDistance > 0 && nextDistance > 0) world.zoom(nextDistance / pinchDistance);
      pinchDistance = nextDistance;
      moved = true;
      return;
    }
    if (!last) return;
    const deltaX = point.x - last.x;
    const deltaY = point.y - last.y;
    if (start && distance(start, point) > TAP_LIMIT) moved = true;
    if (moved) world.pan(deltaX, deltaY);
    last = point;
  };
  const pointerUp = (event) => {
    const point = pointers.get(event.pointerId);
    if (pointers.size === 1 && point && start && !moved && distance(start, point) < TAP_LIMIT) {
      const tile = world.pick(point.x, point.y);
      if (tile) onTap(tile.x, tile.z);
    }
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchDistance = 0;
    if (!pointers.size) {
      start = null;
      last = null;
      moved = false;
    } else {
      start = null;
      last = [...pointers.values()][0];
      moved = true;
    }
  };
  const pointerCancel = (event) => {
    pointers.delete(event.pointerId);
    if (!pointers.size) {
      start = null;
      last = null;
      moved = false;
    }
  };
  const wheel = (event) => {
    event.preventDefault();
    world.zoom(event.deltaY < 0 ? 1.12 : 0.89);
  };
  const resizeObserver = new ResizeObserver(() => world.resize());
  resizeObserver.observe(container);
  const handleResize = () => world.resize();
  window.addEventListener('resize', handleResize, { passive: true });
  window.visualViewport?.addEventListener('resize', handleResize, { passive: true });
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerCancel);
  canvas.addEventListener('wheel', wheel, { passive: false });

  return () => {
    resizeObserver.disconnect();
    window.removeEventListener('resize', handleResize);
    window.visualViewport?.removeEventListener('resize', handleResize);
    canvas.removeEventListener('pointerdown', pointerDown);
    canvas.removeEventListener('pointermove', pointerMove);
    canvas.removeEventListener('pointerup', pointerUp);
    canvas.removeEventListener('pointercancel', pointerCancel);
    canvas.removeEventListener('wheel', wheel);
  };
}
