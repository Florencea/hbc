import { closeDialogSmoothly, el, enableLightDismissFallback } from "./dom.js";

export function wireNativeDialog(dialog, onCloseCallback, signal) {
  enableLightDismissFallback(dialog, signal);
  dialog.addEventListener(
    "cancel",
    (event) => {
      event.preventDefault();
      void closeDialogSmoothly(dialog);
    },
    { signal },
  );
  dialog.addEventListener(
    "close",
    () => {
      dialog.returnValue = "";
      onCloseCallback();
    },
    { signal },
  );
}

export function createDialogCloseButton(getDialog, signal) {
  return el(
    "button",
    {
      type: "button",
      className: "dialog-close-btn",
      signal,
      on: {
        click: () => {
          void closeDialogSmoothly(getDialog());
        },
      },
    },
    "✕",
  );
}
