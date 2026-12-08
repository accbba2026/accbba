// app/api/faculty/attendance/attendance-submit-status/route.js
import { connectToDatabase } from "@/app/lib/mongodb";
import Attendance from "@/app/models/Attendance";
import ClassSession from "@/app/models/ClassSession";
import User from "@/app/models/User";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/app/lib/authUtils";

export async function GET(request) {
  try {
    await connectToDatabase();
    const currentUser = await getCurrentUser();

    if (
      !currentUser ||
      (currentUser.role !== "faculty" && currentUser.role !== "admin")
    ) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 403 }
      );
    }

    const todayStr = new Date().toISOString().split("T")[0];

    const sessions = await ClassSession.find({
      date: { $lte: todayStr },
    })
      .populate("inputBy", "name")
      .sort({ date: -1, createdAt: -1 })
      .lean();

    if (sessions.length === 0) {
      return NextResponse.json({ success: true, data: [] });
    }

    const sessionIds = sessions.map((s) => s._id);

    const attendances = await Attendance.find({
      sessionId: { $in: sessionIds },
    }).select("sessionId");

    const attendanceCountMap = {};
    attendances.forEach((a) => {
      const sid = a.sessionId.toString();
      attendanceCountMap[sid] = (attendanceCountMap[sid] || 0) + 1;
    });

    const studentCounts = await User.aggregate([
      { $match: { role: { $in: ["student", "cr"] } } },
      {
        $group: {
          _id: { semester: "$semester", major: "$major" },
          count: { $sum: 1 },
        },
      },
    ]);

    const totalStudentsMap = {};
    studentCounts.forEach((item) => {
      const key = item._id.major
        ? `${item._id.semester}-${item._id.major}`
        : item._id.semester;
      totalStudentsMap[key] = item.count;
    });

    const statusData = sessions.map((session) => {
      const sid = session._id.toString();
      const markedCount = attendanceCountMap[sid] || 0;

      const key = session.major
        ? `${session.semester}-${session.major}`
        : session.semester;
      const totalStudents = totalStudentsMap[key] || 0;

      return {
        _id: session._id,
        date: session.date,
        semester: session.semester,
        major: session.major,
        note: session.note,
        inputByName: session.inputBy?.name || "System",
        totalStudents,
        markedCount,
        isSubmitted: markedCount > 0,
        isToday: session.date === todayStr,
      };
    });

    return NextResponse.json({ success: true, data: statusData });
  } catch (error) {
    console.error("Error fetching attendance submit status:", error);
    return NextResponse.json(
      { success: false, message: error.message },
      { status: 500 }
    );
  }
}