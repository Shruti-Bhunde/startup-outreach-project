import { API_BASE_URL } from "../services/api";

const ALLOWED_EXTENSIONS = [".pdf", ".docx"];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export function formatFileSize(bytes) {
  if (!bytes && bytes !== 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function validateCvFile(file) {
  if (!file) {
    return "Please select a PDF or DOCX file.";
  }
  const lower = (file.name || "").toLowerCase();
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!hasValidExt) {
    return "Unsupported file type. Only .pdf and .docx files are allowed.";
  }
  if (file.size === 0) {
    return "The selected file is empty (0 bytes).";
  }
  if (file.size > MAX_SIZE_BYTES) {
    return "File exceeds the 5 MB upload limit.";
  }
  return null;
}

export function extractApiError(err, fallback = "Something went wrong. Please try again.") {
  if (!err) return fallback;
  if (err.code === "ERR_API_URL_MISSING" || !API_BASE_URL) {
    return "Backend API URL (VITE_API_BASE_URL) is not configured. Set it in your environment configuration and redeploy.";
  }
  if (err.code === "ERR_NETWORK" || !err.response) {
    return `Unable to reach the backend server at ${API_BASE_URL} (or request was blocked by CORS). Make sure the backend API is running and allows this frontend origin.`;
  }
  const detail = err.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((item) => {
        const loc = Array.isArray(item.loc) ? item.loc.slice(1).join(".") : "";
        return loc ? `${loc}: ${item.msg}` : item.msg;
      })
      .join("; ");
  }
  return err.message || fallback;
}
