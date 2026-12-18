# Body Position Tracker (v0.2.7) - SillyTavern Extension

Extension สำหรับ **SillyTavern** ที่ช่วยติดตามตำแหน่งร่างกาย Posture และสภาพเสื้อผ้าของ NPC ที่กำลังมีปฏิสัมพันธ์โดยตรงกับตัวละครผู้เล่น (Player Character / Awa) แบบเรียลไทม์เบื้องหลัง (Scene Tracking)

---

## 🌟 คุณสมบัติหลัก (v0.2.7 Updates)

1. **Clean Connection Profile & API Preset Dropdown**:
   - กรองเฉพาะรายชื่อ Connection Profiles และ API Presets จริงที่คุณตั้งค่าไว้ใน SillyTavern
   - กรองตัวเลข ค่าพารามิเตอร์ sampler และคีย์ระบบที่ไม่เกี่ยวข้องออกทั้งหมด
2. **Chat Bar Quick Tracker Button**:
   - เพิ่มปุ่ม `[ 👶 Tracker ]` ที่แถบพิมพ์ข้อความแชท ให้กดดูตำแหน่งร่างกายได้ทันที
3. **Hidden Prompt Injection**:
   - แทรกข้อมูล Tracker เข้า Context โมเดลเบื้องหลังอัตโนมัติผ่าน `setExtensionPrompt()`
