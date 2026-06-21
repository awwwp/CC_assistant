import axios from "axios";

// Single axios instance for the whole app. baseURL "/api" is proxied to the
// FastAPI backend by Vite in dev, and served same-origin behind Caddy in prod.
export const api = axios.create({
  baseURL: "/api",
  timeout: 10000,
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Central hook for future global handling (auth redirect, toast, etc.).
    // Per-view try/catch still applies for now.
    return Promise.reject(error);
  },
);
