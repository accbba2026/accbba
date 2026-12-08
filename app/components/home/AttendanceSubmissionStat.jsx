// app/components/home/AttendanceSubmissionStat.jsx
"use client";
import React, { useEffect, useState } from "react";
import {
  FiCheckCircle,
  FiAlertCircle,
  FiClock,
  FiCalendar,
  FiBriefcase,
  FiRefreshCw,
} from "react-icons/fi";
import { format, parseISO } from "date-fns";

const AttendanceSubmissionStat = () => {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchStatus = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/faculty/attendance/attendance-submit-status");
      const json = await res.json();

      if (json.success) {
        setData(json.data);
      } else {
        setError(json.message || "Failed to load status");
      }
    } catch (err) {
      setError("Network error loading attendance status");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const todayStr = format(new Date(), "yyyy-MM-dd");
  
  // Filter today's sessions
  const todaysSessions = data.filter((d) => d.date === todayStr);
  
  // Filter past sessions: ONLY show missed ones, limit to last 5
  const pastMissedSessions = data
    .filter((d) => d.date !== todayStr && !d.isSubmitted)
    .slice(0, 5);

  if (loading) {
    return (
      <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex items-center justify-center min-h-[200px]">
        <FiRefreshCw className="animate-spin text-blue-500 text-2xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 p-5 rounded-2xl border border-red-100 text-red-700 text-sm flex items-center gap-2">
        <FiAlertCircle /> {error}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex flex-col h-full max-h-[500px]">
      {/* Header */}
      <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 shrink-0">
        <div>
          <h3 className="font-bold text-gray-800 flex items-center gap-2">
            <FiCalendar className="text-blue-600" /> Attendance Log Status
          </h3>
          <p className="text-[11px] text-gray-500 mt-0.5">
            Track today's classes and missed submissions
          </p>
        </div>
        <button
          onClick={fetchStatus}
          className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
          title="Refresh"
        >
          <FiRefreshCw size={16} />
        </button>
      </div>

      <div className="overflow-y-auto custom-scrollbar flex-1 p-4 space-y-6">
        
        {/* TODAY'S CLASSES */}
        <div>
          <h4 className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <FiClock /> Today's Sessions
          </h4>
          {todaysSessions.length === 0 ? (
            <div className="bg-gray-50 rounded-xl p-3 text-center text-xs text-gray-500 border border-gray-100 border-dashed">
              No classes scheduled for today.
            </div>
          ) : (
            <div className="space-y-2">
              {todaysSessions.map((session) => (
                <SessionRow key={session._id} session={session} />
              ))}
            </div>
          )}
        </div>

        {/* PAST MISSED CLASSES */}
        {pastMissedSessions.length > 0 && (
          <div>
            <h4 className="text-[11px] font-bold text-amber-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <FiAlertCircle /> Missed (Past)
            </h4>
            <div className="space-y-2">
              {pastMissedSessions.map((session) => (
                <SessionRow key={session._id} session={session} />
              ))}
            </div>
          </div>
        )}

        {/* Empty State - Only if no today's classes AND no past missed classes */}
        {todaysSessions.length === 0 && pastMissedSessions.length === 0 && data.length > 0 && (
          <div className="text-center text-sm text-gray-500 py-10 flex flex-col items-center gap-2">
            <FiCheckCircle className="text-green-500 text-3xl" />
            <p>All attendance is up to date!</p>
          </div>
        )}

        {data.length === 0 && (
          <div className="text-center text-sm text-gray-500 py-10">
            No class sessions have been created yet.
          </div>
        )}
      </div>
    </div>
  );
};

// Simplified row to show just Submitted or Not Submitted
const SessionRow = ({ session }) => {
  return (
    <div
      className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
        session.isSubmitted
          ? "bg-gray-50/50 border-gray-100"
          : "bg-red-50/50 border-red-100"
      }`}
    >
      <div className="flex flex-col gap-0.5 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-bold text-gray-800 text-sm truncate">
            {session.semester} Semester
          </span>
          {session.major && (
            <span className="text-[9px] uppercase font-bold text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded flex items-center gap-1 shrink-0">
              <FiBriefcase size={10} /> {session.major}
            </span>
          )}
        </div>
        <span className="text-[11px] text-gray-500">
          {format(parseISO(session.date), "dd MMM yyyy")}
        </span>
      </div>

      <div className="shrink-0">
        {session.isSubmitted ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-md bg-green-100 text-green-700 border border-green-200">
            <FiCheckCircle size={12} /> Submitted
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-md bg-red-100 text-red-700 border border-red-200">
            <FiAlertCircle size={12} /> Not Submitted
          </span>
        )}
      </div>
    </div>
  );
};

export default AttendanceSubmissionStat;