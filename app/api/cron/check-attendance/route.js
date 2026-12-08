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
    pass: process.env.EMAIL_PASS,
  },
});

export async function GET(request) {
  try {
    await connectToDatabase();

    // 1. Security Check
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return new Response("Unauthorized", { status: 401 });
    }

    // ✅ Get today's date in Bangladesh Time (UTC+6)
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
      attendances.map((a) => a.sessionId.toString())
    );

    // 4. Identify missed sessions
    const missedSessions = sessions.filter(
      (s) => !submittedSessionIds.has(s._id.toString())
    );

    if (missedSessions.length === 0) {
      return NextResponse.json({
        message: "All attendance submitted for today.",
      });
    }

    // 5. Build email content for the admin
    let adminEmailHtml = `
      <div style="font-family: Arial, sans-serif; background-color: #f9fafb; padding: 15px 5px; margin: 0;">
        <div style="max-width: 600px; width: 100%; margin: 0 auto; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
          
          <div style="background-color: #dc2626; padding: 15px; text-align: center;">
            <h2 style="color: #ffffff; margin: 0; font-size: 18px;">Missing Attendance Alert</h2>
          </div>

          <div style="padding: 15px;">
            <p style="color: #374151; font-size: 13px; margin-top: 0; line-height: 1.4;">
              The following classes were scheduled for <b>${todayStr}</b> but attendance was <b>not submitted</b>:
            </p>

            <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
              <thead>
                <tr style="background-color: #f3f4f6; text-align: left;">
                  <th style="padding: 6px 4px; border: 1px solid #e5e7eb; font-size: 10px; color: #6b7280; text-transform: uppercase;">Sem</th>
                  <th style="padding: 6px 4px; border: 1px solid #e5e7eb; font-size: 10px; color: #6b7280; text-transform: uppercase;">Major</th>
                  <th style="padding: 6px 4px; border: 1px solid #e5e7eb; font-size: 10px; color: #6b7280; text-transform: uppercase;">CRs (Name & Phone)</th>
                </tr>
              </thead>
              <tbody>
    `;

    // Array to hold individual email promises for CRs
    const crMailPromises = [];

    // 6. Find ALL CRs for each missed session and build both emails
    for (const session of missedSessions) {
      const query = { role: "cr", semester: session.semester };

      if (session.major) {
        query.major = session.major;
      }

      // ✅ Use .find() to get ALL CRs instead of just one
      let crs = await User.find(query);

      // Fallback
      if ((!crs || crs.length === 0) && session.major) {
        crs = await User.find({ role: "cr", semester: session.semester });
      }

      const majorText = session.major
        ? session.major.split(" ")[0].toUpperCase()
        : "N/A";

      let crDisplayInfo = "";
      let validCrsExist = false;

      if (crs && crs.length > 0) {
        validCrsExist = true;
        
        // Format the list of CRs for the Admin email table
        crDisplayInfo = crs.map(cr => {
          const phone = cr.phone ? cr.phone.replace(/\s+/g, "") : "N/A";
          return `<b>${cr.name}</b> (${phone})`;
        }).join("<br/>");

        // ✅ Queue an individual email for EACH CR
        crs.forEach(cr => {
          const crEmailHtml = `
            <div style="font-family: Arial, sans-serif; background-color: #f9fafb; padding: 15px; margin: 0;">
              <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
                <div style="background-color: #2563eb; padding: 20px; text-align: center;">
                  <h2 style="color: #ffffff; margin: 0; font-size: 20px;">Attendance Reminder</h2>
                </div>
                <div style="padding: 20px;">
                  <p style="color: #374151; font-size: 14px; margin-top: 0;">Dear <b>${cr.name}</b>,</p>
                  <p style="color: #374151; font-size: 14px; line-height: 1.5;">
                    This is a reminder that the attendance for your class today (<b>${todayStr}</b>) has not been submitted yet.
                  </p>
                  <div style="background-color: #f3f4f6; padding: 15px; border-radius: 6px; margin: 20px 0;">
                    <p style="margin: 0; color: #111827; font-size: 14px;"><b>Class Details:</b></p>
                    <ul style="margin: 5px 0 0 0; padding-left: 20px; color: #4b5563; font-size: 14px;">
                      <li><b>Semester:</b> ${session.semester}</li>
                      <li><b>Major:</b> ${majorText}</li>
                    </ul>
                  </div>
                  <p style="color: #374151; font-size: 14px; line-height: 1.5;">
                    Please log in to the portal and submit the attendance immediately.
                  </p>
                </div>
                <div style="background-color: #f9fafb; padding: 15px; text-align: center; border-top: 1px solid #e5e7eb;">
                  <p style="color: #9ca3af; font-size: 12px; margin: 0;">BBA Attendance System</p>
                </div>
              </div>
            </div>
          `;

          // Push the sendMail function to the array
          crMailPromises.push(
            transporter.sendMail({
              from: "accbba2026@gmail.com",
              to: cr.email, // Send to the CR's specific email
              subject: `🚨 Action Required: Submit Attendance for ${session.semester} Sem`,
              html: crEmailHtml,
            })
          );
        });
      } else {
        crDisplayInfo = "No CR Found";
      }

      // Append row to Admin's email
      adminEmailHtml += `
        <tr>
          <td style="padding: 6px 4px; border: 1px solid #e5e7eb; font-size: 11px; color: #111827;"><b>${session.semester}</b></td>
          <td style="padding: 6px 4px; border: 1px solid #e5e7eb; font-size: 11px; color: #111827;">${majorText}</td>
          <td style="padding: 6px 4px; border: 1px solid #e5e7eb; font-size: 11px; color: #111827;">${crDisplayInfo}</td>
        </tr>
      `;
    }

    adminEmailHtml += `
              </tbody>
            </table>
            <p style="margin-top: 15px; color: #4b5563; font-size: 13px; line-height: 1.4;">
              The respective CRs have been emailed automatically to remind them.
            </p>
          </div>
          <div style="background-color: #f9fafb; padding: 10px; text-align: center; border-top: 1px solid #e5e7eb;">
            <p style="color: #9ca3af; font-size: 11px; margin: 0;">This is an automated message from the BBA Attendance System.</p>
          </div>
        </div>
      </div>
    `;

    // 7. Send the Admin Email
    await transporter.sendMail({
      from: "accbba2026@gmail.com",
      to: "sabbir.us.183023@gmail.com",
      subject: `🚨 Missing Attendance Alert - ${todayStr}`,
      html: adminEmailHtml,
    });

    // 8. Send all CR emails simultaneously using Promise.all
    if (crMailPromises.length > 0) {
      await Promise.all(crMailPromises);
    }

    return NextResponse.json({
      success: true,
      message: `Email sent to admin and ${crMailPromises.length} CRs for ${missedSessions.length} missed classes.`,
    });
  } catch (error) {
    console.error("Cron Job Error:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}