// app/api/cron/check-attendance/route.js
import { connectToDatabase } from "@/app/lib/mongodb";
import ClassSession from "@/app/models/ClassSession";
import Attendance from "@/app/models/Attendance";
import User from "@/app/models/User";
import { NextResponse } from "next/server";
import nodemailer from "nodemailer";

// Email transporter (using the same credentials as your OTP service)
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "accbba2026@gmail.com",
    pass: "fpbvhdtnwixrgvtm", // Consider moving this to process.env.EMAIL_PASS
  },
});

export async function GET(request) {
  try {
    await connectToDatabase();

    // 1. Security Check (Optional but recommended)
    // If you are calling this from a cron service like Vercel Cron, you can secure it.
    // const authHeader = request.headers.get("authorization");
    // if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    //   return new Response("Unauthorized", { status: 401 });
    // }

    const todayStr = new Date().toISOString().split("T")[0];

    // 2. Find all sessions for today
    const sessions = await ClassSession.find({ date: todayStr });

    if (sessions.length === 0) {
      return NextResponse.json({ message: "No classes today." });
    }

    const sessionIds = sessions.map((s) => s._id);

    // 3. Find which sessions have attendance
    const attendances = await Attendance.find({
      sessionId: { $in: sessionIds },
    }).select("sessionId");

    const submittedSessionIds = new Set(
      attendances.map((a) => a.sessionId.toString())
    );

    // 4. Identify missed sessions
    const missedSessions = sessions.filter(
      (s) => !submittedSessionIds.has(s._id.toString())
    );

    if (missedSessions.length === 0) {
      return NextResponse.json({ message: "All attendance submitted for today." });
    }

    // 5. Build email content for missed sessions
    let emailHtml = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 10px;">
        <h2 style="color: #dc2626;">Missing Attendance Alert</h2>
        <p>The following classes were scheduled for <b>${todayStr}</b> but attendance was <b>not submitted</b>:</p>
        <table style="width: 100%; border-collapse: collapse; margin-top: 20px;">
          <thead>
            <tr style="background-color: #f3f4f6; text-align: left;">
              <th style="padding: 8px; border: 1px solid #ddd;">Semester</th>
              <th style="padding: 8px; border: 1px solid #ddd;">Major</th>
              <th style="padding: 8px; border: 1px solid #ddd;">CR Name</th>
              <th style="padding: 8px; border: 1px solid #ddd;">CR Phone</th>
            </tr>
          </thead>
          <tbody>
    `;

    // 6. Find the CR for each missed session
    for (const session of missedSessions) {
      // Find the CR for this semester/major
      const query = { role: "cr", semester: session.semester };
      if (session.major) {
        // If it's a senior class, try to find the CR with that specific major.
        // If not found, fall back to any CR for that semester.
        query.major = session.major; 
      }

      let cr = await User.findOne(query);
      
      // Fallback: If no CR found specifically for the major, just find any CR for the semester
      if (!cr && session.major) {
        cr = await User.findOne({ role: "cr", semester: session.semester });
      }

      const crName = cr ? cr.name : "No CR Found";
      const crPhone = cr && cr.phone ? cr.phone : "N/A";
      const majorText = session.major ? session.major.toUpperCase() : "N/A";

      emailHtml += `
        <tr>
          <td style="padding: 8px; border: 1px solid #ddd;"><b>${session.semester}</b> Semester</td>
          <td style="padding: 8px; border: 1px solid #ddd;">${majorText}</td>
          <td style="padding: 8px; border: 1px solid #ddd;">${crName}</td>
          <td style="padding: 8px; border: 1px solid #ddd;">${crPhone}</td>
        </tr>
      `;
    }

    emailHtml += `
          </tbody>
        </table>
        <p style="margin-top: 20px; color: #4b5563;">Please contact the respective CRs and ask them to submit the attendance immediately.</p>
      </div>
    `;

    // 7. Send the Email
    await transporter.sendMail({
      from: "accbba2026@gmail.com",
      to: "sabbir.us.183023@gmail.com",
      subject: `🚨 Missing Attendance Alert - ${todayStr}`,
      html: emailHtml,
    });

    return NextResponse.json({ 
      success: true, 
      message: `Email sent for ${missedSessions.length} missed classes.` 
    });

  } catch (error) {
    console.error("Cron Job Error:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}