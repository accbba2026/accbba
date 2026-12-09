// app/api/cr/assignments/route.js
import { connectToDatabase } from "@/app/lib/mongodb";
import Assignment from "@/app/models/Assignment";
import Course from "@/app/models/Course";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/app/lib/authUtils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic"; // never cache the response

export async function GET(request) {
  try {
    await connectToDatabase();
    const currentUser = await getCurrentUser();

    if (!currentUser || currentUser.role !== "cr") {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 403 },
      );
    }

    const { searchParams } = new URL(request.url);
    const semester = searchParams.get("semester") || currentUser.semester;

    const assignments = await Assignment.find({
      semester,
      status: "published",
    })
      .populate("course", "courseName courseCode")
      .lean(); // plain objects → faster

    // Sort: non-expired first (soonest first), then expired (most recent first)
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const sortedAssignments = assignments.sort((a, b) => {
      const dateA = new Date(a.submissionDate);
      const dateB = new Date(b.submissionDate);
      dateA.setHours(0, 0, 0, 0);
      dateB.setHours(0, 0, 0, 0);

      const diffA = dateA - today;
      const diffB = dateB - today;

      const isExpiredA = diffA < 0;
      const isExpiredB = diffB < 0;

      if (isExpiredA && !isExpiredB) return 1;
      if (!isExpiredA && isExpiredB) return -1;
      if (isExpiredA && isExpiredB) return dateB - dateA;
      return diffA - diffB;
    });

    return NextResponse.json({
      success: true,
      data: sortedAssignments,
      count: sortedAssignments.length,
      semester,
    });
  } catch (error) {
    console.error("Error fetching CR assignments:", error);
    return NextResponse.json(
      { success: false, message: error.message || "Server error" },
      { status: 500 },
    );
  }
}