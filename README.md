# Body Position Tracker (v0.2.6) - SillyTavern Extension

Extension สำหรับ **SillyTavern** ที่ช่วยติดตามตำแหน่งร่างกาย Posture และสภาพเสื้อผ้าของ NPC ที่กำลังมีปฏิสัมพันธ์โดยตรงกับตัวละครผู้เล่น (Awa) แบบเรียลไทม์เบื้องหลัง (Scene Tracking) และแทรกข้อมูล Context ซ่อนผ่าน **Hidden Prompt Injection**

---

## 🌟 คุณสมบัติหลักในเวอร์ชัน 0.2.6

1. **Connection Profiles Support (ดึงและเลือก Connection Profile ที่ตั้งไว้)**:
   - สามารถเลือก **Connection Profile** (ที่ตั้งค่า API, Endpoint, Model และ Key ไว้ใน SillyTavern) สำหรับประมวลผล Scene Tracking เบื้องหลังได้โดยตรง
   - สลับ Profile ทำงานเบื้องหลังอัตโนมัติ แล้วคืนค่ากลับเป็น Active Connection Profile เดิม
2. **Quick Tracker Button หน้าช่องแชท**:
   - ปุ่ม **`[ 👶 Tracker ]`** ข้างช่องพิมพ์แชทสำหรับเปิดดูตำแหน่งร่างกายได้ทันทีโดยไม่ต้องสลับเข้าเมนู Extensions
3. **Active NPC Focused Tracking**:
   - ติดตามเฉพาะ NPC ที่กำลังมีปฏิสัมพันธ์กับตัวละครผู้เล่นเท่านั้น ไม่ติดตามทุกคนพร้อมกัน
4. **Hidden Prompt Injection**:
   - แทรกข้อมูล Tracker เข้า Context ของโมเดลโดยอัตโนมัติผ่าน `setExtensionPrompt()` โดยไม่ปรากฏใน Chat Log

---

## 🛠️ วิธีการติดตั้งและอัปเดตผ่าน GitHub

1. ดาวน์โหลดไฟล์ `BodyPositionTracker-0.2.6.zip` และแตกไฟล์
2. นำไฟล์ทั้ง 4 ไฟล์ (`manifest.json`, `index.js`, `style.css`, `README.md`) ขึ้นอัปโหลดทับไฟล์เดิมบน GitHub Repository
3. เปิด SillyTavern แล้วกด **Refresh หน้าเว็บ (F5)** 1 ครั้ง
