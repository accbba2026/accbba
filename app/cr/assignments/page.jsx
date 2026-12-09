// app/cr/assignments/page.jsx
"use client";
import React, { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "@/app/context/AuthContext";
import {
  FiSearch,
  FiRefreshCw,
  FiFileText,
  FiDownload,
  FiCheckCircle,
  FiPlus,
  FiEdit2,
  FiTrash2,
  FiSave,
  FiX,
  FiAlertCircle,
  FiUserPlus,
  FiChevronDown,
  FiChevronUp,
} from "react-icons/fi";
import { FaStar, FaFilePdf, FaUserCheck } from "react-icons/fa";
import Link from "next/link";
import toast from "react-hot-toast";

// ---------- fetch with timeout ----------
const fetchWithTimeout = async (url, options = {}, timeoutMs = 15000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

const CRAssignmentsPage = () => {
  const { user } = useAuth();

  const [assignments, setAssignments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [assignmentsError, setAssignmentsError] = useState(null);
  const [submissionsLoading, setSubmissionsLoading] = useState({});
  const [expandedAssignments, setExpandedAssignments] = useState({});
  const [assignmentSubmissions, setAssignmentSubmissions] = useState({});
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCourse, setSelectedCourse] = useState("all");

  // guards against double-fetch races (React StrictMode)
  const fetchingRef = useRef(false);

  // Submission Modal
  const [showSubmissionModal, setShowSubmissionModal] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [submissionData, setSubmissionData] = useState({
    studentIds: [],
    studentInput: "",
    submissionDate: "",
  });
  const [studentSuggestions, setStudentSuggestions] = useState([]);

  // Create/Edit Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState(null);

  // Report Modal
  const [showReportModal, setShowReportModal] = useState(false);

  // PDF preview
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState(null);

  const [uploading, setUploading] = useState(false);

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    chapter: "",
    semester: "",
    course: "",
    submissionDate: "",
    dueDate: "",
    instructions: "",
    resources: [{ title: "", url: "" }],
    pdfFile: null,
  });

  const crSemester = user?.semester || "1st";

  const showError = (error) => {
    console.error("Error:", error);
    toast.error(error?.message || "An unexpected error occurred");
  };

  // ---------- assignments fetch (with retry on timeout) ----------
  const fetchAssignments = useCallback(
    async ({ silent = false, isRetry = false } = {}) => {
      if (fetchingRef.current) return;
      fetchingRef.current = true;

      if (!silent) setLoading(true);
      setAssignmentsError(null);

      try {
        let response;
        try {
          response = await fetchWithTimeout(
            `/api/cr/assignments?semester=${encodeURIComponent(crSemester)}`,
            { cache: "no-store" },
            15000,
          );
        } catch (err) {
          if (!isRetry) {
            // one silent retry before surfacing
            fetchingRef.current = false;
            return fetchAssignments({ silent, isRetry: true });
          }
          throw new Error(
            err.name === "AbortError"
              ? "Request timed out. Please check your connection."
              : err.message || "Network error",
          );
        }

        if (!response.ok) {
          const e = await response.json().catch(() => ({}));
          throw new Error(
            e.message || `Server error (${response.status})`,
          );
        }

        const data = await response.json();
        if (!data.success) {
          throw new Error(data.message || "Failed to load assignments");
        }
        setAssignments(data.data || []);
      } catch (err) {
        setAssignmentsError(err.message || "Failed to load assignments");
        setAssignments([]);
        if (!silent) toast.error(err.message || "Failed to load assignments");
      } finally {
        fetchingRef.current = false;
        setLoading(false);
      }
    },
    [crSemester],
  );

  const fetchCourses = useCallback(async () => {
    try {
      const res = await fetchWithTimeout(
        `/api/cr/courses?semester=${encodeURIComponent(crSemester)}`,
        { cache: "no-store" },
        15000,
      );
      if (!res.ok) throw new Error("Failed to fetch courses");
      const data = await res.json();
      if (data.success) setCourses(data.data || []);
    } catch (err) {
      console.error("Error fetching courses:", err);
    }
  }, [crSemester]);

  const fetchStudents = useCallback(async () => {
    try {
      const res = await fetchWithTimeout(
        `/api/cr/get-students?semester=${encodeURIComponent(crSemester)}`,
        { cache: "no-store" },
        15000,
      );
      if (!res.ok) throw new Error("Failed to fetch students");
      const data = await res.json();
      if (data.success) setStudents(data.data || []);
    } catch (err) {
      console.error("Error fetching students:", err);
    }
  }, [crSemester]);

  const fetchSubmissionsForAssignment = async (assignmentId) => {
    setSubmissionsLoading((prev) => ({ ...prev, [assignmentId]: true }));
    try {
      const res = await fetchWithTimeout(
        `/api/cr/assignments/submissions?assignmentId=${assignmentId}`,
        { cache: "no-store" },
        15000,
      );
      if (!res.ok) throw new Error("Failed to fetch submissions");
      const data = await res.json();
      if (data.success) {
        setAssignmentSubmissions((prev) => ({
          ...prev,
          [assignmentId]: data.data || [],
        }));
      }
    } catch (err) {
      console.error("Error fetching submissions:", err);
      toast.error("Could not load submissions. Try expanding again.");
    } finally {
      setSubmissionsLoading((prev) => ({ ...prev, [assignmentId]: false }));
    }
  };

  const toggleAssignment = async (assignmentId) => {
    const isExpanded = expandedAssignments[assignmentId];
    setExpandedAssignments((prev) => ({
      ...prev,
      [assignmentId]: !isExpanded,
    }));
    if (!isExpanded && !assignmentSubmissions[assignmentId]) {
      await fetchSubmissionsForAssignment(assignmentId);
    }
  };

  useEffect(() => {
    if (!user) return;
    fetchAssignments();
    fetchCourses();
    fetchStudents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?._id, user?.id]);

  // ---------- filters ----------
  const filterCourses = [
    ...new Map(
      assignments.map((a) => [
        a.course?._id,
        {
          id: a.course?._id,
          name: a.course?.courseName,
          code: a.course?.courseCode,
        },
      ]),
    ).values(),
  ].filter((c) => c.id);

  const filteredAssignments = assignments.filter((assignment) => {
    const title = (assignment.title || "").toLowerCase();
    const courseName = (assignment.course?.courseName || "").toLowerCase();
    const q = searchTerm.toLowerCase();
    const matchesSearch = title.includes(q) || courseName.includes(q);
    const matchesCourse =
      selectedCourse === "all" || assignment.course?._id === selectedCourse;
    return matchesSearch && matchesCourse;
  });

  // ---------- student select ----------
  const handleStudentInputChange = (e) => {
    const value = e.target.value;
    setSubmissionData((p) => ({ ...p, studentInput: value }));
    if (value.length > 1) {
      const filtered = students.filter(
        (s) =>
          s.collegeId?.includes(value) ||
          s.name?.toLowerCase().includes(value.toLowerCase()),
      );
      setStudentSuggestions(filtered.slice(0, 5));
    } else {
      setStudentSuggestions([]);
    }
  };

  const addStudent = (student) => {
    setSubmissionData((p) =>
      p.studentIds.includes(student._id)
        ? { ...p, studentInput: "" }
        : {
            ...p,
            studentIds: [...p.studentIds, student._id],
            studentInput: "",
          },
    );
    setStudentSuggestions([]);
  };

  const addMultipleStudents = (collegeIdsString) => {
    const ids = collegeIdsString.split(/[,\s]+/).filter(Boolean);
    const found = students.filter((s) => ids.includes(s.collegeId));
    const missing = ids.filter(
      (id) => !students.some((s) => s.collegeId === id),
    );

    setSubmissionData((p) => {
      const next = [...p.studentIds];
      found.forEach((s) => {
        if (!next.includes(s._id)) next.push(s._id);
      });
      return { ...p, studentIds: next, studentInput: "" };
    });
    setStudentSuggestions([]);

    if (missing.length) {
      toast.error(`Not found: ${missing.join(", ")}`);
    }
    if (found.length) {
      toast.success(`Added ${found.length} student(s)`);
    }
  };

  const removeStudent = (studentId) => {
    setSubmissionData((p) => ({
      ...p,
      studentIds: p.studentIds.filter((id) => id !== studentId),
    }));
  };

  // ---------- submit assignment ----------
  const handleSubmitAssignment = async (e) => {
    e.preventDefault();
    if (submissionData.studentIds.length === 0) {
      toast.error("Please select at least one student");
      return;
    }
    if (!submissionData.submissionDate) {
      toast.error("Please select submission date");
      return;
    }
    setUploading(true);
    const tid = toast.loading("Submitting...");
    try {
      const res = await fetchWithTimeout(
        "/api/cr/assignments/bulk-submit",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            assignmentId: selectedAssignment._id,
            studentIds: submissionData.studentIds,
            submissionDate: submissionData.submissionDate,
          }),
        },
        20000,
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Submission failed");
      }
      toast.success(
        `Submitted for ${data.submittedCount ?? submissionData.studentIds.length} student(s)`,
        { id: tid },
      );
      setShowSubmissionModal(false);
      setSubmissionData({
        studentIds: [],
        studentInput: "",
        submissionDate: "",
      });
      await fetchSubmissionsForAssignment(selectedAssignment._id);
    } catch (err) {
      toast.error(err.message || "Submission failed", { id: tid });
    } finally {
      setUploading(false);
    }
  };

  const getSubmissionStatus = (submissionDate) => {
    if (!submissionDate) return { text: "No Date", color: "gray" };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const subDate = new Date(submissionDate);
    subDate.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((subDate - today) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return { text: "Submit Day", color: "orange" };
    if (diffDays === 1) return { text: "1 Day Left", color: "green" };
    if (diffDays === 2) return { text: "2 Days Left", color: "green" };
    if (diffDays > 2) return { text: `${diffDays} Days Left`, color: "green" };
    return { text: "Expired", color: "red" };
  };

  // ---------- file + upload ----------
  const validateFile = (file) => {
    if (!file) return { valid: false, message: "No file selected" };
    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      return {
        valid: false,
        message: `File too large! Max 10MB. Yours is ${(file.size / (1024 * 1024)).toFixed(2)}MB`,
      };
    }
    if (file.type !== "application/pdf") {
      return { valid: false, message: "Only PDF files are allowed!" };
    }
    return { valid: true };
  };

  const uploadFileToCloudinary = async (file, retries = 3) => {
    for (let i = 0; i < retries; i++) {
      try {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("upload_preset", "bba_assignments");

        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 60000);
        const res = await fetch(
          `https://api.cloudinary.com/v1_1/dgbfi39pm/upload`,
          { method: "POST", body: fd, signal: controller.signal },
        );
        clearTimeout(t);

        if (!res.ok) {
          const e = await res.json().catch(() => ({}));
          throw new Error(e.error?.message || `Upload failed (${res.status})`);
        }
        const data = await res.json();
        if (!data.secure_url) throw new Error("No URL returned from Cloudinary");
        return {
          success: true,
          url: data.secure_url,
          publicId: data.public_id,
          fileName: file.name,
          fileSize: file.size,
        };
      } catch (err) {
        console.error(`Upload attempt ${i + 1} failed:`, err);
        if (i === retries - 1) {
          return {
            success: false,
            message: err.message || "Failed to upload file after retries",
          };
        }
        await new Promise((r) => setTimeout(r, 1000 * Math.pow(2, i)));
      }
    }
    return { success: false, message: "Upload failed" };
  };

  // ---------- CR create/edit ----------
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((p) => ({ ...p, [name]: value }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const v = validateFile(file);
    if (!v.valid) {
      toast.error(v.message);
      e.target.value = "";
      return;
    }
    if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
    setPdfPreviewUrl(URL.createObjectURL(file));
    setFormData((p) => ({ ...p, pdfFile: file }));
    toast.success(`Selected: ${file.name}`);
  };

  const clearSelectedPdf = () => {
    if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
    setPdfPreviewUrl(null);
    setFormData((p) => ({ ...p, pdfFile: null }));
  };

  const addResource = () =>
    setFormData((p) => ({
      ...p,
      resources: [...p.resources, { title: "", url: "" }],
    }));

  const removeResource = (index) =>
    setFormData((p) => ({
      ...p,
      resources: p.resources.filter((_, i) => i !== index),
    }));

  const updateResource = (index, field, value) =>
    setFormData((p) => {
      const next = [...p.resources];
      next[index] = { ...next[index], [field]: value };
      return { ...p, resources: next };
    });

  const openCreateModal = () => {
    setIsEditing(false);
    setEditingAssignment(null);
    clearSelectedPdf();
    setFormData({
      title: "",
      description: "",
      chapter: "",
      semester: crSemester,
      course: "",
      submissionDate: "",
      dueDate: "",
      instructions: "",
      resources: [{ title: "", url: "" }],
      pdfFile: null,
    });
    setShowCreateModal(true);
  };

  const openEditModal = (assignment) => {
    setIsEditing(true);
    setEditingAssignment(assignment);
    clearSelectedPdf();
    setFormData({
      title: assignment.title || "",
      description: assignment.description || "",
      chapter: assignment.chapter || "",
      semester: assignment.semester || crSemester,
      course: assignment.course?._id || assignment.course || "",
      submissionDate: assignment.submissionDate?.split("T")[0] || "",
      dueDate: assignment.dueDate?.split("T")[0] || "",
      instructions: assignment.instructions || "",
      resources: assignment.resources?.length
        ? assignment.resources
        : [{ title: "", url: "" }],
      pdfFile: null,
    });
    setShowCreateModal(true);
  };

  const openSubmissionModal = async (assignment) => {
    setSelectedAssignment(assignment);
    await fetchSubmissionsForAssignment(assignment._id);
    setSubmissionData({ studentIds: [], studentInput: "", submissionDate: "" });
    setShowSubmissionModal(true);
  };

  const handleCreateAssignment = async (e) => {
    e.preventDefault();
    setUploading(true);

    const tid = toast.loading(isEditing ? "Updating..." : "Creating...");
    try {
      if (!formData.title) throw new Error("Title is required");
      if (!formData.description) throw new Error("Description is required");
      if (!formData.course) throw new Error("Please select a course");

      let pdfData = null;
      if (formData.pdfFile) {
        const up = await uploadFileToCloudinary(formData.pdfFile);
        if (!up.success) throw new Error(up.message);
        pdfData = {
          pdfUrl: up.url,
          pdfPublicId: up.publicId,
          pdfFileName: up.fileName,
          pdfFileSize: up.fileSize,
        };
      }

      const url = isEditing
        ? "/api/cr/assignments/update"
        : "/api/cr/assignments/create";
      const method = isEditing ? "PUT" : "POST";
      const body = {
        title: formData.title,
        description: formData.description,
        chapter: formData.chapter,
        semester: formData.semester,
        course: formData.course,
        submissionDate: formData.submissionDate,
        dueDate: formData.dueDate,
        instructions: formData.instructions,
        ...pdfData,
      };

      const res = await fetchWithTimeout(
        url,
        {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            isEditing ? { id: editingAssignment._id, ...body } : body,
          ),
        },
        30000,
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Request failed");
      }

      toast.success(
        isEditing
          ? "Assignment updated successfully!"
          : "Assignment created successfully!",
        { id: tid },
      );
      setShowCreateModal(false);
      clearSelectedPdf();
      fetchAssignments({ silent: true });
    } catch (err) {
      toast.error(err.message || "Request failed", { id: tid });
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteAssignment = async (id) => {
    if (
      !confirm(
        "⚠️ Are you sure? All student submissions will be permanently deleted!",
      )
    )
      return;

    setLoading(true);
    const tid = toast.loading("Deleting...");
    try {
      const res = await fetchWithTimeout(
        "/api/cr/assignments/delete",
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
        },
        20000,
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Delete failed");
      }
      toast.success("Assignment deleted successfully!", { id: tid });
      fetchAssignments({ silent: true });
    } catch (err) {
      toast.error(err.message || "Delete failed", { id: tid });
    } finally {
      setLoading(false);
    }
  };

  // ---------- formatters ----------
  const formatDateShort = (date) => {
    if (!date) return "N/A";
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  // ---------- course colors ----------
  const courseColorMap = React.useMemo(() => {
    const map = new Map();
    const lightColors = [
      "bg-green-200",
      "bg-blue-200",
      "bg-yellow-200",
      "bg-purple-200",
      "bg-pink-200",
      "bg-indigo-200",
      "bg-red-200",
      "bg-orange-200",
      "bg-teal-200",
      "bg-cyan-200",
      "bg-amber-200",
      "bg-lime-200",
      "bg-emerald-200",
      "bg-fuchsia-200",
      "bg-rose-200",
      "bg-sky-200",
    ];
    let i = 0;
    assignments.forEach((a) => {
      const id = a.course?._id;
      if (id && !map.has(id)) {
        map.set(id, lightColors[i % lightColors.length]);
        i++;
      }
    });
    return map;
  }, [assignments]);

  // ---------- render ----------
  return (
    <div className="min-h-screen bg-gray-50 py-4 sm:py-8">
      <div className="container mx-auto px-3 sm:px-4 max-w-7xl">
        {/* Header */}
        <div className="mb-6 sm:mb-8">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <div className="flex items-center gap-2 sm:gap-3 mb-2">
                <FaStar className="text-2xl sm:text-3xl text-green-600" />
                <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">
                  Assignments
                </h1>
              </div>
              <p className="text-sm sm:text-base text-gray-600 ml-0 sm:ml-11">
                View, submit, and manage assignments for {crSemester} Semester
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setShowReportModal(true)}
                className="flex items-center gap-2 px-3 py-2 sm:px-4 sm:py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm sm:text-base"
              >
                <FiFileText /> Generate Report
              </button>
              <button
                onClick={openCreateModal}
                className="flex items-center gap-2 px-3 py-2 sm:px-4 sm:py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition text-sm sm:text-base"
              >
                <FiPlus /> Create Assignment
              </button>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="block text-gray-700 mb-2 text-sm font-medium">
                Search
              </label>
              <div className="relative">
                <FiSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by title or course..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full text-gray-600 pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-gray-700 mb-2 text-sm font-medium">
                Course
              </label>
              <select
                value={selectedCourse}
                onChange={(e) => setSelectedCourse(e.target.value)}
                className="w-full text-gray-600 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 text-sm"
              >
                <option value="all">All Courses</option>
                {filterCourses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.name} ({course.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <button
                onClick={() => {
                  fetchAssignments();
                  fetchStudents();
                }}
                className="w-full px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition flex items-center justify-center gap-2 text-sm"
              >
                <FiRefreshCw className={loading ? "animate-spin" : ""} />{" "}
                Refresh
              </button>
            </div>
          </div>
        </div>

        {/* Error / Retry */}
        {assignmentsError && (
          <div className="mb-4 sm:mb-6 p-4 rounded-lg bg-red-50 border border-red-200 flex flex-col sm:flex-row items-start sm:items-center gap-3">
            <FiAlertCircle className="text-red-600 flex-shrink-0" size={20} />
            <p className="text-sm text-red-800 flex-1 break-words">
              {assignmentsError}
            </p>
            <button
              onClick={() => fetchAssignments()}
              className="flex items-center gap-2 px-3 py-1.5 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm"
            >
              <FiRefreshCw size={14} /> Reload
            </button>
          </div>
        )}

        {/* Assignments List */}
        <div className="space-y-4">
          {filteredAssignments.length === 0 ? (
            <div className="text-center py-8 sm:py-12 bg-white rounded-lg border border-gray-200">
              <FiFileText className="text-4xl sm:text-5xl text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 text-sm sm:text-base">
                {loading
                  ? "Loading..."
                  : assignmentsError
                    ? "Could not load assignments"
                    : "No assignments found for your semester"}
              </p>
              {assignmentsError && (
                <button
                  onClick={() => fetchAssignments()}
                  className="mt-3 px-3 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition inline-flex items-center gap-1"
                >
                  <FiRefreshCw size={12} /> Try Again
                </button>
              )}
            </div>
          ) : (
            filteredAssignments.map((assignment) => {
              const submissions = assignmentSubmissions[assignment._id] || [];
              const isExpanded = expandedAssignments[assignment._id];
              const isLoadingSubmissions = submissionsLoading[assignment._id];

              return (
                <div
                  key={assignment._id}
                  className={`rounded-xl shadow-sm border border-gray-200 overflow-hidden hover:shadow-md transition ${
                    courseColorMap.get(assignment.course?._id) || "bg-white"
                  }`}
                >
                  <div className="p-4 sm:p-6">
                    <div className="flex flex-col sm:flex-row justify-between items-start gap-3">
                      <div className="flex-1 w-full">
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                          <Link
                            href={`/cr/assignments/view/${assignment._id}`}
                            className="flex-shrink-0"
                          >
                            <FaFilePdf className="text-red-500 text-lg sm:text-xl hover:text-red-600 transition-colors" />
                          </Link>
                          <Link
                            href={`/cr/assignments/view/${assignment._id}`}
                            className="text-base sm:text-lg font-semibold text-gray-900 break-words flex-1 hover:text-green-600 transition-colors"
                          >
                            {assignment.title}
                          </Link>
                          {(() => {
                            const status = getSubmissionStatus(
                              assignment.submissionDate,
                            );
                            const statusColors = {
                              orange: "bg-orange-100 text-orange-700",
                              green: "bg-green-100 text-green-700",
                              red: "bg-red-100 text-red-700",
                              gray: "bg-gray-100 text-gray-700",
                            };
                            return (
                              <span
                                className={`px-2 py-1 rounded-full text-xs whitespace-nowrap ${statusColors[status.color]}`}
                              >
                                {status.text}
                              </span>
                            );
                          })()}
                        </div>
                        <p className="text-gray-600 mb-2 text-[12px] sm:text-base break-words">
                          Submission:{" "}
                          {new Date(
                            assignment.submissionDate,
                          ).toLocaleDateString("en-US", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            weekday: "long",
                          })}
                        </p>
                        <div className="flex flex-wrap gap-3 text-xs sm:text-sm text-gray-500">
                          <span className="break-words">
                            📚{" "}
                            {assignment.course?.courseName
                              ?.split(" ")
                              .slice(0, 3)
                              .join(" ") || "N/A"}
                          </span>
                          {assignment.dueDate && (
                            <span>
                              📅 Due: {formatDateShort(assignment.dueDate)}
                            </span>
                          )}
                          {assignment.chapter && (
                            <span>📖 Ch: {assignment.chapter}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 w-full sm:w-auto justify-start">
                        {assignment.pdfUrl && (
                          <button
                            onClick={() =>
                              window.open(assignment.pdfUrl, "_blank")
                            }
                            className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition flex-shrink-0"
                            title="Download Assignment"
                          >
                            <FiDownload size={16} />
                          </button>
                        )}
                        <button
                          onClick={() => openSubmissionModal(assignment)}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition flex-shrink-0"
                          title="Mark Submissions"
                        >
                          <FiUserPlus size={16} />
                        </button>
                        <button
                          onClick={() => openEditModal(assignment)}
                          className="p-2 text-yellow-600 hover:bg-yellow-50 rounded-lg transition flex-shrink-0"
                          title="Edit Assignment"
                        >
                          <FiEdit2 size={16} />
                        </button>
                        <button
                          onClick={() =>
                            handleDeleteAssignment(assignment._id)
                          }
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition flex-shrink-0"
                          title="Delete Assignment"
                        >
                          <FiTrash2 size={16} />
                        </button>
                        <button
                          onClick={() => toggleAssignment(assignment._id)}
                          className="p-2 text-gray-600 hover:bg-gray-50 rounded-lg transition flex-shrink-0"
                          title={
                            isExpanded ? "Hide Submissions" : "View Submissions"
                          }
                        >
                          {isExpanded ? (
                            <FiChevronUp size={16} />
                          ) : (
                            <FiChevronDown size={16} />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-gray-100 bg-gray-50">
                      <div className="p-3 sm:p-4">
                        <h4 className="font-medium text-gray-900 mb-3 flex items-center gap-2 text-sm sm:text-base">
                          <FiCheckCircle className="text-green-600" />
                          Student Submissions
                        </h4>
                        {isLoadingSubmissions ? (
                          <div className="text-center py-6 sm:py-8">
                            <div className="animate-spin rounded-full h-6 w-6 sm:h-8 sm:w-8 border-b-2 border-green-600 mx-auto"></div>
                            <p className="text-gray-500 mt-2 text-sm">
                              Loading submissions...
                            </p>
                          </div>
                        ) : submissions.length === 0 ? (
                          <p className="text-gray-500 text-center py-4 text-sm">
                            No submissions yet
                          </p>
                        ) : (
                          <div className="overflow-x-auto -mx-3 sm:mx-0">
                            <div className="min-w-[500px] sm:min-w-0">
                              <table className="w-full text-xs sm:text-sm">
                                <thead className="bg-gray-100">
                                  <tr>
                                    <th className="px-2 sm:px-4 text-gray-600 py-2 text-left">
                                      #
                                    </th>
                                    <th className="px-2 sm:px-4 text-gray-600 py-2 text-left">
                                      Student
                                    </th>
                                    <th className="px-2 sm:px-4 text-gray-600 py-2 text-left">
                                      ID
                                    </th>
                                    <th className="px-2 sm:px-4 text-gray-600 py-2 text-left">
                                      Date
                                    </th>
                                    <th className="px-2 sm:px-4 text-gray-600 py-2 text-left">
                                      Status
                                    </th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200">
                                  {submissions.map((sub, index) => (
                                    <tr
                                      key={sub._id}
                                      className="hover:bg-gray-100 transition"
                                    >
                                      <td className="px-2 sm:px-4 py-2 text-gray-600">
                                        {index + 1}
                                      </td>
                                      <td className="px-2 sm:px-4 py-2 font-medium text-gray-900 break-words max-w-[120px] sm:max-w-none">
                                        {sub.studentName || sub.student?.name}
                                      </td>
                                      <td className="px-2 sm:px-4 py-2 text-gray-600 text-xs sm:text-sm">
                                        {sub.studentCollegeId ||
                                          sub.student?.collegeId}
                                      </td>
                                      <td className="px-2 sm:px-4 py-2 text-gray-600 text-xs sm:text-sm whitespace-nowrap">
                                        {sub.submittedAt
                                          ? formatDateShort(sub.submittedAt)
                                          : "N/A"}
                                      </td>
                                      <td className="px-2 sm:px-4 py-2">
                                        <span className="inline-block text-xs text-gray-700 px-2 py-0.5 rounded-full font-medium whitespace-nowrap">
                                          {(() => {
                                            const sd = new Date(
                                              sub.submittedAt,
                                            );
                                            const dd = new Date(
                                              assignment?.submissionDate,
                                            );
                                            sd.setHours(0, 0, 0, 0);
                                            dd.setHours(0, 0, 0, 0);
                                            return sd <= dd
                                              ? "✅ On Time"
                                              : "⚠️ Late";
                                          })()}
                                        </span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Report Modal */}
        {showReportModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-2 sm:p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
              <div className="flex justify-between items-center p-6 border-b border-gray-200">
                <h2 className="text-xl font-semibold text-gray-900">
                  Generate Assignment Report
                </h2>
                <button
                  onClick={() => setShowReportModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <FiX size={24} />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                  <p className="text-sm text-blue-800">
                    This will take you to the report page showing all students
                    and their submission status for all assignments.
                  </p>
                </div>
                <div className="flex gap-3 pt-4">
                  <Link href="/cr/assignments/report" className="flex-1">
                    <button className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                      <FiFileText /> View Report
                    </button>
                  </Link>
                  <button
                    onClick={() => setShowReportModal(false)}
                    className="flex-1 bg-gray-300 text-gray-700 py-2 rounded-lg hover:bg-gray-400 transition"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Submission Modal */}
        {showSubmissionModal && selectedAssignment && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-2 sm:p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
              <div className="sticky top-0 bg-white z-10 flex justify-between items-center p-4 sm:p-6 border-b border-gray-200">
                <h2 className="text-lg sm:text-xl font-semibold text-gray-900 pr-4">
                  Submit:{" "}
                  {selectedAssignment.title?.length > 30
                    ? selectedAssignment.title.substring(0, 30) + "..."
                    : selectedAssignment.title}
                </h2>
                <button
                  onClick={() => setShowSubmissionModal(false)}
                  className="text-gray-400 hover:text-gray-600 flex-shrink-0"
                >
                  <FiX size={20} />
                </button>
              </div>

              <form
                onSubmit={handleSubmitAssignment}
                className="p-4 sm:p-6 space-y-4"
              >
                <div>
                  <label className="block text-gray-700 mb-2 font-medium text-sm sm:text-base">
                    Submission Date *
                  </label>
                  <input
                    type="datetime-local"
                    value={submissionData.submissionDate}
                    onChange={(e) =>
                      setSubmissionData({
                        ...submissionData,
                        submissionDate: e.target.value,
                      })
                    }
                    required
                    className="w-full text-gray-600 px-3 sm:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 text-sm"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Select the date when submission was made
                  </p>
                </div>

                <div>
                  <label className="block text-gray-700 mb-2 font-medium text-sm sm:text-base">
                    Add by College ID (comma separated)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      placeholder="e.g., 521017, 521018, 521019"
                      className="flex-1 text-gray-600 px-3 sm:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 text-sm"
                      onBlur={(e) => {
                        if (e.target.value) {
                          addMultipleStudents(e.target.value);
                          e.target.value = "";
                        }
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-gray-700 mb-2 font-medium text-sm sm:text-base">
                    Search and Add Student
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={submissionData.studentInput}
                      onChange={handleStudentInputChange}
                      placeholder="Search by name or college ID..."
                      className="w-full text-gray-600 px-3 sm:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 text-sm"
                    />
                    {studentSuggestions.length > 0 && (
                      <div className="absolute z-10 w-full bg-white border border-gray-200 rounded-lg mt-1 shadow-lg max-h-48 overflow-y-auto">
                        {studentSuggestions.map((student) => (
                          <button
                            key={student._id}
                            type="button"
                            onClick={() => addStudent(student)}
                            className="w-full text-left px-3 sm:px-4 py-2 hover:bg-gray-50 flex justify-between items-center text-sm"
                          >
                            <span className="text-gray-600 break-words flex-1">
                              {student.name}
                            </span>
                            <span className="text-xs text-gray-500 ml-2">
                              {student.collegeId}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-gray-700 mb-2 font-medium text-sm sm:text-base">
                    Selected Students ({submissionData.studentIds.length})
                  </label>
                  <div className="border border-gray-200 rounded-lg max-h-48 overflow-y-auto">
                    {submissionData.studentIds.length === 0 ? (
                      <p className="text-gray-500 text-center py-4 text-sm">
                        No students selected
                      </p>
                    ) : (
                      submissionData.studentIds.map((studentId) => {
                        const student = students.find(
                          (s) => s._id === studentId,
                        );
                        if (!student) return null;
                        return (
                          <div
                            key={studentId}
                            className="flex justify-between items-center p-3 border-b border-gray-100 hover:bg-gray-50"
                          >
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-gray-900 text-sm break-words">
                                {student.name}
                              </p>
                              <p className="text-xs text-gray-500">
                                ID: {student.collegeId}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeStudent(studentId)}
                              className="text-red-500 hover:text-red-700 ml-2 flex-shrink-0"
                            >
                              <FiX size={16} />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                  <p className="text-xs sm:text-sm text-yellow-800 flex items-center gap-2">
                    <FiAlertCircle className="flex-shrink-0" />
                    <span>
                      Submissions will be marked as &apos;Late&apos; if the
                      submission date is after the due date.
                    </span>
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-4">
                  <button
                    type="submit"
                    disabled={
                      uploading || submissionData.studentIds.length === 0
                    }
                    className="flex-1 bg-green-600 text-white py-2 rounded-lg hover:bg-green-700 transition disabled:opacity-50 flex items-center justify-center gap-2 text-sm sm:text-base"
                  >
                    <FaUserCheck size={14} />
                    {uploading
                      ? "Submitting..."
                      : `Submit for ${submissionData.studentIds.length} Student(s)`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSubmissionModal(false)}
                    className="flex-1 bg-gray-300 text-gray-700 py-2 rounded-lg hover:bg-gray-400 transition text-sm sm:text-base"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Create/Edit Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-2 sm:p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
              <div className="sticky top-0 bg-white z-10 flex justify-between items-center p-4 sm:p-6 border-b border-gray-200">
                <h2 className="text-lg sm:text-xl font-semibold text-gray-900">
                  {isEditing ? "Edit Assignment" : "Create New Assignment"}
                </h2>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <FiX size={20} />
                </button>
              </div>

              <form
                onSubmit={handleCreateAssignment}
                className="p-4 sm:p-6 space-y-4"
              >
                <div>
                  <label className="block text-gray-700 mb-2 font-medium text-sm sm:text-base">
                    Title *
                  </label>
                  <input
                    type="text"
                    name="title"
                    value={formData.title}
                    onChange={handleInputChange}
                    required
                    className="w-full text-gray-600 px-3 sm:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 mb-2 font-medium text-sm sm:text-base">
                    Description *
                  </label>
                  <textarea
                    name="description"
                    value={formData.description}
                    onChange={handleInputChange}
                    required
                    rows="3"
                    className="w-full text-gray-600 px-3 sm:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 mb-2 font-medium text-sm sm:text-base">
                    Course *
                  </label>
                  <select
                    name="course"
                    value={formData.course}
                    onChange={handleInputChange}
                    required
                    className="w-full text-gray-600 px-3 sm:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 text-sm"
                  >
                    <option value="">Select a course</option>
                    {courses.map((course) => (
                      <option key={course._id} value={course._id}>
                        {course.courseName} ({course.courseCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-gray-700 mb-2 font-medium text-sm sm:text-base">
                    Chapter
                  </label>
                  <input
                    type="text"
                    name="chapter"
                    value={formData.chapter}
                    onChange={handleInputChange}
                    className="w-full text-gray-600 px-3 sm:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 mb-2 font-medium text-sm sm:text-base">
                    Semester
                  </label>
                  <input
                    type="text"
                    value={formData.semester}
                    disabled
                    className="w-full text-gray-600 px-3 sm:px-4 py-2 border border-gray-300 rounded-lg bg-gray-50 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-gray-700 mb-2 font-medium text-sm sm:text-base">
                      Submission Date
                    </label>
                    <input
                      type="date"
                      name="submissionDate"
                      value={formData.submissionDate}
                      onChange={handleInputChange}
                      className="w-full text-gray-600 px-3 sm:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-gray-700 mb-2 font-medium text-sm sm:text-base">
                    Instructions
                  </label>
                  <textarea
                    name="instructions"
                    value={formData.instructions}
                    onChange={handleInputChange}
                    rows="2"
                    className="w-full text-gray-600 px-3 sm:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 text-sm"
                  />
                </div>

                {/* Resources */}
                <div>
                  <label className="block text-gray-700 mb-2 font-medium text-sm sm:text-base">
                    Resources / Materials
                  </label>
                  <div className="space-y-3">
                    {formData.resources.map((resource, index) => (
                      <div key={index} className="flex gap-2 items-start">
                        <div className="flex-1 grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="Resource title"
                            value={resource.title}
                            onChange={(e) =>
                              updateResource(index, "title", e.target.value)
                            }
                            className="text-gray-600 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 text-sm"
                          />
                          <input
                            type="url"
                            placeholder="Resource URL"
                            value={resource.url}
                            onChange={(e) =>
                              updateResource(index, "url", e.target.value)
                            }
                            className="text-gray-600 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 text-sm"
                          />
                        </div>
                        {formData.resources.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeResource(index)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                          >
                            <FiTrash2 size={16} />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={addResource}
                      className="flex items-center gap-1 text-sm text-green-600 hover:text-green-700"
                    >
                      <FiPlus size={14} /> Add Resource
                    </button>
                  </div>
                </div>

                {/* PDF upload with preview */}
                <div>
                  <label className="block text-gray-700 mb-2 font-medium text-sm sm:text-base">
                    PDF File
                  </label>

                  {!formData.pdfFile && (
                    <div className="relative border-2 border-dashed border-gray-300 rounded-lg p-6 transition-colors hover:border-blue-400 hover:bg-blue-50/30">
                      <input
                        type="file"
                        accept=".pdf"
                        onChange={handleFileChange}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                      <div className="flex flex-col items-center justify-center text-center pointer-events-none">
                        <svg
                          className="w-10 h-10 text-gray-400 mb-2"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                          />
                        </svg>
                        <p className="text-gray-600 text-sm font-medium">
                          Click to upload or drag and drop
                        </p>
                        <p className="text-gray-400 text-xs mt-1">
                          PDF files only • Max 10MB
                        </p>
                      </div>
                    </div>
                  )}

                  {formData.pdfFile && pdfPreviewUrl && (
                    <div className="border border-gray-200 rounded-lg overflow-hidden bg-gray-50">
                      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-white border-b border-gray-200">
                        <div className="flex items-center gap-2 min-w-0">
                          <FaFilePdf className="text-red-500 flex-shrink-0" />
                          <p className="text-sm text-gray-800 truncate">
                            {formData.pdfFile.name}
                          </p>
                          <p className="text-xs text-gray-500 whitespace-nowrap">
                            ({(formData.pdfFile.size / 1024).toFixed(0)} KB)
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={clearSelectedPdf}
                          className="p-1 text-red-600 hover:bg-red-50 rounded transition flex-shrink-0"
                          title="Remove file"
                        >
                          <FiX size={16} />
                        </button>
                      </div>
                      <iframe
                        src={pdfPreviewUrl}
                        title="PDF preview"
                        className="w-full h-64 bg-white"
                      />
                    </div>
                  )}

                  {isEditing && !formData.pdfFile && (
                    <p className="text-xs text-gray-500 mt-2">
                      Leave empty to keep existing file.
                    </p>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-4">
                  <button
                    type="submit"
                    disabled={uploading}
                    className="flex-1 bg-green-600 text-white py-2 rounded-lg hover:bg-green-700 transition disabled:opacity-50 flex items-center justify-center gap-2 text-sm sm:text-base"
                  >
                    <FiSave />
                    {uploading
                      ? "Processing..."
                      : isEditing
                        ? "Update Assignment"
                        : "Create Assignment"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="flex-1 bg-gray-300 text-gray-700 py-2 rounded-lg hover:bg-gray-400 transition text-sm sm:text-base"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CRAssignmentsPage;