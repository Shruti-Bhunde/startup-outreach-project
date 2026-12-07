import axios from "axios";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 25000,
});

apiClient.interceptors.request.use((config) => {
  if (!API_BASE_URL) {
    const err = new Error("Backend API URL is not configured (VITE_API_BASE_URL).");
    err.code = "ERR_API_URL_MISSING";
    return Promise.reject(err);
  }
  return config;
});

// System
export async function getHealth() {
  const { data } = await apiClient.get("/health");
  return data;
}

export async function getDbTest() {
  const { data } = await apiClient.get("/db-test");
  return data;
}

// Profiles
export async function uploadCv(file, onUploadProgress) {
  const formData = new FormData();
  formData.append("file", file);
  const { data } = await apiClient.post("/api/profiles/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (event) => {
      if (onUploadProgress && event.total) {
        const pct = Math.round((event.loaded * 100) / event.total);
        onUploadProgress(pct);
      }
    },
  });
  return data;
}

export async function listProfiles() {
  const { data } = await apiClient.get("/api/profiles");
  return data;
}

export async function getProfile(profileId) {
  const { data } = await apiClient.get(`/api/profiles/${profileId}`);
  return data;
}

export async function updateProfile(profileId, payload) {
  const { data } = await apiClient.put(`/api/profiles/${profileId}`, payload);
  return data;
}

export async function deleteProfile(profileId, confirmDeleteOutreach = false) {
  const { data } = await apiClient.delete(`/api/profiles/${profileId}`, {
    params: confirmDeleteOutreach ? { confirm_delete_outreach: true } : undefined,
  });
  return data;
}

// Startups
export async function listStartups(filters = {}) {
  const params = {};
  if (filters.industry) params.industry = filters.industry;
  if (filters.location) params.location = filters.location;
  if (filters.startup_name) params.startup_name = filters.startup_name;
  const { data } = await apiClient.get("/api/startups", { params });
  return data;
}

export async function listStartupIndustries() {
  const { data } = await apiClient.get("/api/startups/industries");
  return data;
}

export async function getStartup(startupId) {
  const { data } = await apiClient.get(`/api/startups/${startupId}`);
  return data;
}

// Founders
export async function listFounders(filters = {}) {
  const params = {};
  if (filters.founder_name) params.founder_name = filters.founder_name;
  if (filters.startup_id) params.startup_id = filters.startup_id;
  if (filters.startup_name) params.startup_name = filters.startup_name;
  if (filters.designation) params.designation = filters.designation;
  if (filters.industry) params.industry = filters.industry;
  const { data } = await apiClient.get("/api/founders", { params });
  return data;
}

export async function getFounder(founderId) {
  const { data } = await apiClient.get(`/api/founders/${founderId}`);
  return data;
}

// Matching
export async function rankFounders(profileId, limit = null) {
  const params = limit ? { limit } : undefined;
  const { data } = await apiClient.post(`/api/matching/rank/${profileId}`, null, { params });
  return data;
}

// Email Generation & Editing
export async function generateEmail({ profile_id, founder_id, prefer_ollama = false }) {
  const { data } = await apiClient.post("/api/emails/generate", {
    profile_id,
    founder_id,
    prefer_ollama,
  });
  return data;
}

export async function getEmail(outreachId) {
  const { data } = await apiClient.get(`/api/emails/${outreachId}`);
  return data;
}

export async function updateEmail(outreachId, payload) {
  const { data } = await apiClient.put(`/api/emails/${outreachId}`, payload);
  return data;
}

export async function testSendEmail(outreachId, testMode = true) {
  const { data } = await apiClient.post(`/api/emails/test-send/${outreachId}`, {
    test_mode: testMode,
  });
  return data;
}

// Outreach Management
export async function listOutreach(filters = {}) {
  const params = {};
  if (filters.status) params.status = filters.status;
  if (filters.profile_id) params.profile_id = filters.profile_id;
  if (filters.founder_id) params.founder_id = filters.founder_id;
  const { data } = await apiClient.get("/api/outreach", { params });
  return data;
}

export async function getOutreachRecord(outreachId) {
  const { data } = await apiClient.get(`/api/outreach/${outreachId}`);
  return data;
}

export async function getOutreachByProfile(profileId) {
  const { data } = await apiClient.get(`/api/outreach/profile/${profileId}`);
  return data;
}

export async function updateOutreachStatus(outreachId, status) {
  const { data } = await apiClient.patch(`/api/outreach/${outreachId}/status`, { status });
  return data;
}

export async function deleteOutreachDraft(outreachId) {
  const { data } = await apiClient.delete(`/api/outreach/${outreachId}`);
  return data;
}

export { API_BASE_URL };
