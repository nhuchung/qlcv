import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini SDK with telemetry header
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// Endpoint to generate smart, personalized daily insights from Gemini
app.post("/api/ai/reminder", async (req, res) => {
  try {
    const { username, tasks, localTime } = req.body;

    if (!tasks || !Array.isArray(tasks)) {
      return res.status(400).json({ error: "Invalid task list" });
    }

    const taskCount = tasks.length;
    const completedCount = tasks.filter(t => t.status === "completed").length;
    const pendingTasks = tasks.filter(t => t.status === "pending");
    
    // Sort pending tasks by priority and deadline
    const highPriority = pendingTasks.filter(t => t.priority === "high");
    const mediumPriority = pendingTasks.filter(t => t.priority === "medium");
    const lowPriority = pendingTasks.filter(t => t.priority === "low");

    const prompt = `
Bạn là một trợ lý thông minh hỗ trợ Quản lý Thời gian và Hiệu suất cá nhân người dùng có tên là "${username || 'Người dùng'}".
Hãy phân tích danh sách nhiệm vụ sau dây và viết một báo cáo/nhắc nhở ngắn gọn, thông minh, truyền cảm hứng và hữu ích bằng TIẾNG VIỆT.

Thông tin bối cảnh:
- Thời gian địa phương hiện tại: ${localTime || new Date().toISOString()}
- Tổng nhiệm vụ: ${taskCount}
- Đã hoàn thành: ${completedCount}
- Chưa hoàn thành (Đang chờ): ${pendingTasks.length}
  + Độ ưu tiên Cao (High): ${highPriority.length} nhiệm vụ
  + Độ ưu tiên Trung bình (Medium): ${mediumPriority.length} nhiệm vụ
  + Độ ưu tiên Thấp (Low): ${lowPriority.length} nhiệm vụ

Danh sách các nhiệm vụ đang chờ (chỉ hiển thị tối đa 5 việc quan trọng nhất):
${pendingTasks.slice(0, 5).map((t, idx) => `- [${t.priority.toUpperCase()}] "${t.title}" (Hạn chót: ${t.dueDate || 'Không có'})`).join("\n")}

Yêu cầu định dạng đầu ra (Hãy trả về một đối tượng JSON thuần túy, không có thẻ code md, không có text bao bọc bên ngoài, khớp với schema dưới):
{
  "greeting": "Một lời chào ngắn, năng lượng và ấm áp chào ngày mới / buổi tối",
  "quote": "Một câu nói truyền cảm hứng về thời gian, kỷ luật hoặc sự tập trung",
  "priorityWarning": "Cảnh báo hoặc lời khuyên cụ thể cho các tác vụ High/Medium priority sắp đến hạn",
  "todayAdvice": "Lời khuyên sắp xếp thời gian làm việc hôm nay, phân bổ sức lực và nghỉ ngơi hợp lý",
  "cheerUp": "Một câu cổ vũ ngắn gọn giúp người dùng có động lực"
}
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      }
    });

    const aiResponseText = response.text || "{}";
    const cleanedJson = aiResponseText.replace(/```json/g, "").replace(/```/g, "").trim();
    
    res.json(JSON.parse(cleanedJson));
  } catch (error) {
    console.error("Gemini Error:", error);
    res.status(500).json({ 
      error: "Không thể kết nối với dịch vụ AI nhắc nhở.",
      greeting: "Chào mừng quý khách trở lại!",
      quote: "Hành trình vạn dặm khởi đầu từ một bước chân.",
      priorityWarning: "Vui lòng hoàn thành các tác vụ đúng hạn để đạt hiệu quả cao nhất.",
      todayAdvice: "Hãy tập trung vào việc quan trọng nhất của bạn hôm nay.",
      cheerUp: "Chúc bạn một ngày làm việc tràn đầy hiệu suất!"
    });
  }
});

// Configure Vite middleware for development vs static serve for production
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
