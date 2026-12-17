export function NavWaterRipple() {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
      aria-hidden="true"
    >
      <div className="healthgrid-nav-ripple-ring healthgrid-nav-ripple-one" />
      <div className="healthgrid-nav-ripple-ring healthgrid-nav-ripple-two" />
      <div className="healthgrid-nav-ripple-ring healthgrid-nav-ripple-three" />
      <div className="healthgrid-nav-bottom-wave" />
      <div className="healthgrid-nav-glass-glint" />
    </div>
  );
}
