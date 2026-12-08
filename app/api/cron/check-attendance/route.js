// app/api/cron/check-attendance/route.js
import { connectToDatabase } from "@/app/lib/mongodb";
import ClassSession from "@/app/models/ClassSession";
import Attendance from "@/app/models/Attendance";
import User from "@/app/models/User";
import { NextResponse } from "next/server";
import nodemailer from "nodemailer";

// ✅ Use Environment Variables for Email
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "accbba2026@gmail.com",
    pass: process.env.EMAIL_PASS, // Using the EMAIL_PASS from your .env
  },
});

export async function GET(request) {
  try {
    await connectToDatabase();

    // 1. Security Check (Optional but highly recommended for production)
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return new Response("Unauthorized", { status: 401 });
    }

    // ✅ Get today's date in Bangladesh Time (UTC+6) in YYYY-MM-DD format
    const now = new Date();
    const bdTime = new Date(now.getTime() + 6 * 60 * 60 * 1000);
    const todayStr = bdTime.toISOString().split("T")[0];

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
      attendances.map((a) => a.sessionId.toString()),
    );

    // 4. Identify missed sessions
    const missedSessions = sessions.filter(
      (s) => !submittedSessionIds.has(s._id.toString()),
    );

    if (missedSessions.length === 0) {
      return NextResponse.json({
        message: "All attendance submitted for today.",
      });
    }

    // 5. Build email content for missed sessions
    let emailHtml = `
      <div style="font-family: Arial, sans-serif; background-color: #f9fafb; padding: 15px 5px; margin: 0;">
        <div style="max-width: 600px; width: 100%; margin: 0 auto; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
          
          <!-- Header -->
          <div style="background-color: #dc2626; padding: 15px; text-align: center;">
            <h2 style="color: #ffffff; margin: 0; font-size: 18px;">Missing Attendance Alert</h2>
          </div>

          <!-- Body -->
          <div style="padding: 15px;">
            <p style="color: #374151; font-size: 13px; margin-top: 0; line-height: 1.4;">
              The following classes were scheduled for <b>${todayStr}</b> but attendance was <b>not submitted</b>:
            </p>

            <!-- Fitted Table -->
            <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
              <thead>
                <tr style="background-color: #f3f4f6; text-align: left;">
                  <th style="padding: 6px 4px; border: 1px solid #e5e7eb; font-size: 10px; color: #6b7280; text-transform: uppercase; word-wrap: break-word;">Sem</th>
                  <th style="padding: 6px 4px; border: 1px solid #e5e7eb; font-size: 10px; color: #6b7280; text-transform: uppercase; word-wrap: break-word;">Major</th>
                  <th style="padding: 6px 4px; border: 1px solid #e5e7eb; font-size: 10px; color: #6b7280; text-transform: uppercase; word-wrap: break-word;">CR Name</th>
                  <th style="padding: 6px 4px; border: 1px solid #e5e7eb; font-size: 10px; color: #6b7280; text-transform: uppercase; word-wrap: break-word;">Phone</th>
                </tr>
              </thead>
              <tbody>
    `;

    // 6. Find the CR for each missed session
    for (const session of missedSessions) {
      const query = { role: "cr", semester: session.semester };

      if (session.major) {
        query.major = session.major;
      }

      let cr = await User.findOne(query);

      if (!cr && session.major) {
        cr = await User.findOne({ role: "cr", semester: session.semester });
      }

      const crName = cr ? cr.name : "No CR";
      // Remove any spaces from the phone number to save space
      const crPhone = cr && cr.phone ? cr.phone.replace(/\s+/g, "") : "N/A";
      // Only show the first word of the major to save space (e.g., FINANCE instead of FINANCE & BANKING)
      const majorText = session.major
        ? session.major.split(" ")[0].toUpperCase()
        : "N/A";

      emailHtml += `
                  <tr>
                    <td style="padding: 6px 4px; border: 1px solid #e5e7eb; font-size: 11px; color: #111827; word-wrap: break-word;"><b>${session.semester}</b></td>
                    <td style="padding: 6px 4px; border: 1px solid #e5e7eb; font-size: 11px; color: #111827; word-wrap: break-word;">${majorText}</td>
                    <td style="padding: 6px 4px; border: 1px solid #e5e7eb; font-size: 11px; color: #111827; word-wrap: break-word;">${crName}</td>
                    <td style="padding: 6px 4px; border: 1px solid #e5e7eb; font-size: 11px; color: #111827; word-wrap: break-word;">${crPhone}</td>
                  </tr>
      `;
    }

    emailHtml += `
                </tbody>
              </table>
            
            <p style="margin-top: 15px; color: #4b5563; font-size: 13px; line-height: 1.4;">
              Please contact the respective CRs and ask them to submit the attendance immediately.
            </p>
          </div>
          
          <!-- Footer -->
          <div style="background-color: #f9fafb; padding: 10px; text-align: center; border-top: 1px solid #e5e7eb;">
            <p style="color: #9ca3af; font-size: 11px; margin: 0;">
              This is an automated message from the BBA Attendance System.
            </p>
          </div>
        </div>
      </div>
    `;

    // 6. Find the CR for each missed session
    for (const session of missedSessions) {
      const query = { role: "cr", semester: session.semester };

      // If it's a senior class, try to find the CR with that specific major.
      if (session.major) {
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
      message: `Email sent for ${missedSessions.length} missed classes.`,
    });
  } catch (error) {
    console.error("Cron Job Error:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 },
    );
  }
}
