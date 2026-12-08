// app/faculty/class-schedule/page.jsx
"use client";
import React, { useState, useEffect, useCallback } from "react";
import { toast, Toaster } from "react-hot-toast";
import { 
  FiChevronLeft, FiChevronRight, FiPlus, FiCalendar, 
  FiX, FiInfo, FiBriefcase, FiRefreshCw, FiTrash2, FiAlertTriangle
} from "react-icons/fi";
import { 
  format, addMonths, subMonths, startOfMonth, endOfMonth, 
  startOfWeek, endOfWeek, isSameMonth, isSameDay, addDays,
  subDays, parseISO
} from "date-fns";

const MAJOR_OPTIONS = [
  "finance & banking",
  "marketing",
  "management",
  "accounting",
];
const SEMESTERS = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"];

export default function ClassSchedulePage() {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(false);
  
  // Date range for fetching
  const [rangeStart, setRangeStart] = useState(format(subDays(new Date(), 15), "yyyy-MM-dd"));
  const [rangeEnd, setRangeEnd] = useState(format(addDays(new Date(), 15), "yyyy-MM-dd"));

  // Add Modal state
  const [showModal, setShowModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState("");
  const [formData, setFormData] = useState({
    semester: "1st",
    major: "",
    note: "",
  });
  const [submitting, setSubmitting] = useState(false);

  // ✅ NEW: Delete Modal state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Fetch Data
  const fetchClasses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/faculty/class-schedule?startDate=${rangeStart}&endDate=${rangeEnd}`);
      const json = await res.json();
      
      if (json.success) {
        setClasses(json.data);
      } else {
        toast.error(json.error || "Failed to load schedule");
      }
    } catch (err) {
      toast.error("Network error fetching schedule");
    } finally {
      setLoading(false);
    }
  }, [rangeStart, rangeEnd]);

  useEffect(() => {
    fetchClasses();
  }, [fetchClasses]);

  // Calendar Logic
  const nextMonth = () => setCurrentMonth(addMonths(currentMonth, 1));
  const prevMonth = () => setCurrentMonth(subMonths(currentMonth, 1));

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart, { weekStartsOn: 5 });
  const endDate = endOfWeek(monthEnd, { weekStartsOn: 5 });

  const rows = [];
  let days = [];
  let day = startDate;

  while (day <= endDate) {
    for (let i = 0; i < 7; i++) {
      const cloneDay = day;
      const dateString = format(day, "yyyy-MM-dd");
      const isToday = isSameDay(day, new Date());
      const isCurrentMonth = isSameMonth(day, monthStart);
      
      const dayClasses = classes.filter((c) => c.date === dateString);

      days.push(
        <div
          key={day}
          className={`min-h-[90px] sm:min-h-[120px] p-1 sm:p-2 border border-gray-100 flex flex-col transition-colors
            ${!isCurrentMonth ? "bg-gray-50/50 text-gray-400" : "bg-white text-gray-800 hover:bg-slate-50"}
            ${isToday ? "bg-blue-50/30 ring-1 ring-inset ring-blue-200" : ""}
          `}
        >
          <div className="flex justify-between items-start mb-1">
            <div className="flex flex-col items-center">
              <span className={`text-[10px] sm:text-xs font-bold w-5 h-5 sm:w-6 sm:h-6 flex items-center justify-center rounded-full ${isToday ? "bg-blue-600 text-white shadow-sm" : ""}`}>
                {format(day, "d")}
              </span>
              {isToday && (
                <span className="text-[8px] font-bold text-blue-600 uppercase mt-0.5 tracking-tighter">
                  Today
                </span>
              )}
            </div>
            
            <button
              onClick={() => handleOpenModal(cloneDay)}
              className="text-gray-400 hover:text-blue-600 hover:bg-blue-50 p-0.5 sm:p-1 rounded-md transition-colors"
              title="Add Class"
            >
              <FiPlus size={14} />
            </button>
          </div>

          {/* Classes List */}
          <div className="flex-1 overflow-y-auto custom-scrollbar space-y-0.5 sm:space-y-1">
            {dayClasses.map((cls) => (
              <div 
                key={cls._id} 
                className="group relative text-[8px] sm:text-[10px] p-1 rounded bg-indigo-50 border border-indigo-100 text-indigo-800 flex flex-col gap-0.5"
              >
                <div className="font-bold flex items-start justify-between gap-1 w-full">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-1 min-w-0">
                    <span>{cls.semester} Sem</span>
                    {cls.major && (
                      <span className="text-[7px] sm:text-[8px] bg-indigo-200 px-1 rounded uppercase truncate max-w-[65px] sm:max-w-[80px]" title={cls.major}>
                        {cls.major}
                      </span>
                    )}
                  </div>
                  
                  {/* ✅ DELETE BUTTON (Shows on hover for desktop, always visible for mobile) */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenDeleteModal(cls);
                    }}
                    className="text-indigo-400 hover:text-red-600 opacity-100 sm:opacity-0 md:group-hover:opacity-100 transition-opacity p-0.5 shrink-0"
                    title="Delete Class"
                  >
                    <FiTrash2 size={12} />
                  </button>
                </div>
                {cls.note && <span className="text-gray-500 italic truncate leading-tight">{cls.note}</span>}
              </div>
            ))}
          </div>
        </div>
      );
      day = addDays(day, 1);
    }
    rows.push(
      <div className="grid grid-cols-7" key={day}>
        {days}
      </div>
    );
    days = [];
  }

  // Handlers
  const handleOpenModal = (dateObj) => {
    setSelectedDate(format(dateObj, "yyyy-MM-dd"));
    setFormData({ semester: "1st", major: "", note: "" });
    setShowModal(true);
  };

  const handleOpenDeleteModal = (cls) => {
    setDeleteTarget(cls);
    setShowDeleteModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (["7th", "8th"].includes(formData.semester) && !formData.major) {
      toast.error("Please select a major for 7th/8th semester");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/faculty/class-schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: selectedDate, ...formData }),
      });

      const data = await res.json();
      if (data.success) {
        toast.success("Class scheduled successfully!");
        setShowModal(false);
        fetchClasses();
      } else {
        toast.error(data.error || "Failed to add class");
      }
    } catch (err) {
      toast.error("Network error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSubmit = async () => {
    if (!deleteTarget) return;
    setDeleting(true);

    try {
      const res = await fetch(`/api/faculty/class-schedule?id=${deleteTarget._id}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (data.success) {
        toast.success("Class deleted successfully");
        setShowDeleteModal(false);
        fetchClasses();
      } else {
        toast.error(data.error || "Failed to delete class");
      }
    } catch (err) {
      toast.error("Network error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-8 font-sans text-gray-800">
      <Toaster position="top-center" />
      
      <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6">
        
        {/* Header & Range Selector */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100">
          <div>
            <h1 className="text-lg sm:text-2xl font-bold text-gray-900 flex items-center gap-2">
              <FiCalendar className="text-blue-600 text-lg sm:text-2xl" /> Class Schedule
            </h1>
            <p className="text-[10px] sm:text-sm text-gray-500 mt-1">Manage and view classes across semesters</p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[10px] sm:text-sm bg-gray-50 p-2 rounded-xl border border-gray-200 w-full lg:w-auto">
            <span className="font-medium px-1 text-gray-600 hidden sm:inline">Range:</span>
            <input 
              type="date" 
              value={rangeStart} 
              onChange={(e) => setRangeStart(e.target.value)}
              className="px-1.5 sm:px-2 py-1 rounded-lg border border-gray-200 bg-white outline-none focus:ring-2 focus:ring-blue-500 w-full sm:w-auto"
            />
            <span className="text-gray-400 hidden sm:inline">to</span>
            <input 
              type="date" 
              value={rangeEnd} 
              onChange={(e) => setRangeEnd(e.target.value)}
              className="px-1.5 sm:px-2 py-1 rounded-lg border border-gray-200 bg-white outline-none focus:ring-2 focus:ring-blue-500 w-full sm:w-auto"
            />
            <button 
              onClick={fetchClasses}
              className="p-1.5 sm:p-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors w-full sm:w-auto flex justify-center mt-1 sm:mt-0"
              title="Refresh"
            >
              <FiRefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {/* Calendar Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="flex justify-between items-center p-3 sm:p-4 border-b border-gray-100">
            <h2 className="text-sm sm:text-lg font-bold text-gray-800">
              {format(currentMonth, "MMM yyyy")}
            </h2>
            <div className="flex gap-1 sm:gap-2">
              <button onClick={prevMonth} className="p-1 sm:p-2 hover:bg-gray-100 rounded-lg transition-colors border border-gray-200">
                <FiChevronLeft size={14} className="sm:w-4 sm:h-4" />
              </button>
              <button onClick={() => setCurrentMonth(new Date())} className="px-2 sm:px-3 py-1 text-[10px] sm:text-sm font-medium hover:bg-gray-100 rounded-lg transition-colors border border-gray-200">
                Today
              </button>
              <button onClick={nextMonth} className="p-1 sm:p-2 hover:bg-gray-100 rounded-lg transition-colors border border-gray-200">
                <FiChevronRight size={14} className="sm:w-4 sm:h-4" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto custom-scrollbar">
            <div className="min-w-[650px] sm:min-w-full">
              <div className="grid grid-cols-7 bg-slate-50 border-b border-gray-200 text-center py-1 sm:py-2 text-[9px] sm:text-xs font-bold text-gray-500 uppercase tracking-wider">
                <div>Fri</div>
                <div>Sat</div>
                <div>Sun</div>
                <div>Mon</div>
                <div>Tue</div>
                <div>Wed</div>
                <div>Thu</div>
              </div>

              <div className="flex flex-col">
                {rows}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Add Class Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-gray-100 max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center p-3 sm:p-4 border-b border-gray-100 bg-gray-50/50 shrink-0">
              <h3 className="font-bold text-gray-800 flex items-center gap-1.5 sm:gap-2 text-xs sm:text-base">
                <FiCalendar className="text-blue-600 shrink-0" /> 
                Add Class: {format(parseISO(selectedDate), "dd MMM yyyy")}
              </h3>
              <button 
                onClick={() => setShowModal(false)}
                className="p-1 text-gray-400 hover:text-gray-700 hover:bg-gray-200 rounded-full transition-colors shrink-0"
              >
                <FiX size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3 sm:space-y-4 overflow-y-auto custom-scrollbar">
              <div>
                <label className="block text-[11px] sm:text-sm font-semibold text-gray-700 mb-1">Semester *</label>
                <select
                  value={formData.semester}
                  onChange={(e) => setFormData({ ...formData, semester: e.target.value, major: "" })}
                  className="w-full px-2 sm:px-3 py-2 text-xs sm:text-sm bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-medium"
                  required
                >
                  {SEMESTERS.map((sem) => (
                    <option key={sem} value={sem}>{sem} Semester</option>
                  ))}
                </select>
              </div>

              {["7th", "8th"].includes(formData.semester) && (
                <div className="animate-fade-in-down">
                  <label className="block text-[11px] sm:text-sm font-semibold text-gray-700 mb-1 flex items-center gap-1">
                    <FiBriefcase className="text-indigo-500" /> Major *
                  </label>
                  <select
                    value={formData.major}
                    onChange={(e) => setFormData({ ...formData, major: e.target.value })}
                    className="w-full px-2 sm:px-3 py-2 text-xs sm:text-sm bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-medium capitalize"
                    required
                  >
                    <option value="">Select Major</option>
                    {MAJOR_OPTIONS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] sm:text-sm font-semibold text-gray-700 mb-1">Note (Optional)</label>
                <input
                  type="text"
                  value={formData.note}
                  onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                  placeholder="e.g. Extra class"
                  className="w-full px-2 sm:px-3 py-2 text-xs sm:text-sm bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="bg-blue-50 text-blue-800 p-2.5 sm:p-3 rounded-lg text-[10px] sm:text-xs flex items-start gap-1.5 sm:gap-2">
                <FiInfo className="shrink-0 mt-0.5" />
                <p>Adds <b>{formData.semester} Sem</b> on {format(parseISO(selectedDate), "dd MMM yyyy")}.</p>
              </div>

              <div className="flex gap-2 sm:gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-2 sm:py-2.5 text-xs sm:text-sm font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2 sm:py-2.5 text-xs sm:text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md shadow-blue-200 transition-all disabled:opacity-50 flex items-center justify-center"
                >
                  {submitting ? "Saving..." : "Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ✅ DELETE CONFIRMATION MODAL */}
      {showDeleteModal && deleteTarget && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden border border-gray-100 transform transition-all">
            <div className="p-5 text-center">
              <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-3">
                <FiAlertTriangle size={24} />
              </div>
              <h3 className="text-base sm:text-lg font-bold text-gray-900 mb-1">
                Delete Class?
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 mb-4">
                Are you sure you want to delete the <b>{deleteTarget.semester} Semester</b> class on{" "}
                {format(parseISO(deleteTarget.date), "dd MMM yyyy")}? 
                This will also remove all attendance marked for this class. This action cannot be undone.
              </p>

              <div className="flex gap-2 sm:gap-3 w-full">
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(false)}
                  className="flex-1 py-2 sm:py-2.5 text-xs sm:text-sm font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteSubmit}
                  disabled={deleting}
                  className="flex-1 py-2 sm:py-2.5 text-xs sm:text-sm font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl shadow-md shadow-red-200 transition-all disabled:opacity-50 flex items-center justify-center"
                >
                  {deleting ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Styles */}
      <style jsx global>{`
        .custom-scrollbar::-webkit-scrollbar { width: 4px; height: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
        
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        .animate-fade-in { animation: fadeIn 0.2s ease-out forwards; }
        
        @keyframes fadeInDown { from { opacity: 0; transform: translateY(-5px); } to { opacity: 1; transform: translateY(0); } }
        .animate-fade-in-down { animation: fadeInDown 0.2s ease-out forwards; }
      `}</style>
    </div>
  );
}