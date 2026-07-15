import "./app/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "./app/theme";
import { queryClient } from "./lib/queryClient";
import App from "./App";

// Tự động cập nhật: khi Service Worker mới chiếm quyền (bản mới deploy), tự nạp lại
// → hết cảnh kẹt bản cũ / phải xóa cache tay. Bỏ qua lần cài SW đầu tiên.
if ("serviceWorker" in navigator) {
  let reloaded = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloaded || !hadController) return;
    reloaded = true;
    window.location.reload();
  });
  const checkForUpdate = () => {
    navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {});
  };
  window.addEventListener("focus", checkForUpdate);
  setInterval(checkForUpdate, 30 * 60 * 1000); // rà bản mới mỗi 30 phút
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        {/* Worker serve ở ROOT → không cần basename. */}
        <BrowserRouter>
          <App />
        </BrowserRouter>
        <Toaster position="top-center" richColors closeButton />
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
