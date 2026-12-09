// app/api/student/attendance/route.js
import { connectToDatabase } from "@/app/lib/mongodb";
import Attendance from "@/app/models/Attendance";
import User from "@/app/models/User";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/app/lib/authUtils";

// Semesters where major is irrelevant (1st–6th) vs. major-specific (7th–8th)
const MAJOR_SPECIFIC_SEMESTERS = ["7th", "8th"];

export async function GET(request) {
  try {
    await connectToDatabase();
    const currentUser = await getCurrentUser();

    if (!currentUser) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get("studentId");
    const semester = searchParams.get("semester");

    if (!studentId || !semester) {
      return NextResponse.json(
        { success: false, message: "Student ID and semester are required" },
        { status: 400 }
      );
    }

    if (studentId !== currentUser._id.toString()) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 403 }
      );
    }

    // Fetch the student to get their major
    const studentInfo = await User.findById(studentId).select(
      "name collegeId email semester major"
    );
    if (!studentInfo) {
      return NextResponse.json(
        { success: false, message: "Student not found" },
        { status: 404 }
      );
    }

    const studentMajor = studentInfo.major || null;
    const isMajorSpecific = MAJOR_SPECIFIC_SEMESTERS.includes(semester);

    // Build the scope filter:
    //  - 1st–6th: major is null for everyone; just match semester
    //  - 7th–8th: must match the student's major
    const scopeFilter = isMajorSpecific
      ? { semester, major: studentMajor }
      : { semester, major: null };

    // Step 1: Only class days relevant to THIS student's major
    const allClassDates = await Attendance.distinct("date", scopeFilter);

    // Step 2: Only this student's records within their major scope
    const studentAttendance = await Attendance.find({
      ...scopeFilter,
      studentId,
    })
      .populate("studentId", "name collegeId email")
      .populate("inputBy", "name")
      .sort({ date: 1 });

    // Step 3–4: Build the present-date map and grouped data
    const presentDatesMap = new Map();
    studentAttendance.forEach((record) => {
      presentDatesMap.set(record.date, record);
    });

    const groupedByDate = {};
    allClassDates.forEach((date) => {
      groupedByDate[date] = presentDatesMap.has(date)
        ? [presentDatesMap.get(date)]
        : [];
    });

    const sortedDates = [...allClassDates].sort(
      (a, b) => new Date(a) - new Date(b)
    );

    return NextResponse.json({
      success: true,
      data: groupedByDate,
      dates: sortedDates,
      totalDates: allClassDates.length,
      studentInfo: {
        name: studentInfo.name || currentUser.name,
        collegeId: studentInfo.collegeId || currentUser.collegeId,
        semester: studentInfo.semester || currentUser.semester,
        major: studentInfo.major || null,
      },
      debug: {
        semester,
        majorScope: isMajorSpecific ? studentMajor : null,
        totalClassDays: allClassDates.length,
        studentPresentDays: studentAttendance.length,
        absentDays: allClassDates.length - studentAttendance.length,
      },
    });
  } catch (error) {
    console.error("Error fetching student attendance:", error);
    return NextResponse.json(
      { success: false, message: error.message },
      { status: 500 }
    );
  }
}