import wallpaper from "./background-dithered.webp?inline";

export function CustomWallpaper() {
  return (
    <div
      aria-hidden="true"
      data-custom-home-wallpaper=""
      className="pointer-events-none absolute inset-0 z-0"
      style={{ backgroundColor: "#05060a" }}
    >
      <img
        src={wallpaper}
        alt=""
        decoding="sync"
        className="h-full w-full object-cover [image-rendering:pixelated]"
      />
    </div>
  );
}
