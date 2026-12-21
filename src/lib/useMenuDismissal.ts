import { useEffect } from "react";

export function useMenuDismissal(
  open: boolean,
  setMenu: (value: null) => void,
  { closeOnBlur = false }: { closeOnBlur?: boolean } = {},
) {
  useEffect(() => {
    if (!open) return;

    const close = () => setMenu(null);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };

    window.addEventListener("pointerdown", close);
    window.addEventListener("resize", close);
    if (closeOnBlur) window.addEventListener("blur", close);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("resize", close);
      if (closeOnBlur) window.removeEventListener("blur", close);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, setMenu, closeOnBlur]);
}
