# Body Position Tracker (v0.2.3) - SillyTavern Extension

Extension สำหรับ **SillyTavern** ติดตามตำแหน่งร่างกาย Posture และสภาพเสื้อผ้าของ NPC ที่กำลังมีปฏิสัมพันธ์กับตัวละครผู้เล่น (Awa) แบบเรียลไทม์เบื้องหลัง (Scene Tracking) และแทรก Context กลับเข้าโมเดลอัตโนมัติผ่าน **Hidden Prompt Injection**

---

## ⚠️ หากติดตั้งแล้วไม่เห็นหน้าตั้งค่า (Troubleshooting)

หากติดตั้งผ่าน GitHub แล้วไม่เห็นเมนูใน SillyTavern ให้เช็ก 2 จุดนี้:

1. **โครงสร้างไฟล์บน GitHub (สำคัญที่สุด)**:
   - ไฟล์ทั้ง 4 ไฟล์ (`manifest.json`, `index.js`, `style.css`, `README.md`) **ต้องอยู่หน้าแรกสุดของ Repository ทันที**
   - **ห้ามสร้างโฟลเดอร์ครอบไว้** (เช่น เข้าเว็บไปแล้วเจอโฟลเดอร์ `BodyPositionTracker` ก่อน แล้วค่อยคลิกเข้าไปเจอไฟล์) หากมีโฟลเดอร์ครอบ SillyTavern จะอ่าน `manifest.json` ไม่เจอ
2. **กด Refresh หน้าเว็บ SillyTavern (F5)** 1 ครั้งหลังกด Install

---

## 🌟 คุณสมบัติหลัก (Features)

1. **Active NPC Focused Tracking**: ติดตามเฉพาะ NPC ที่กำลังมีปฏิสัมพันธ์กับผู้เล่น
2. **Hidden Prompt Injection**: ซ่อนข้อมูลใน Context ไม่ให้ปรากฏใน Chat Log RP
3. **Per-Chat Isolation**: ข้อมูลเก็บแยกรายแชทใน `chatMetadata`
4. **Flexible API / Preset Selection**:
   - **Active Preset**: ใช้ Preset ปัจจุบันใน SillyTavern
   - **Select Preset**: เลือก Preset ใดก็ได้ใน SillyTavern สำหรับวิเคราะห์ฉากเบื้องหลัง
   - **External API**: ใช้ API นอก (OpenAI Compatible Endpoint)
