# devLaunch Project Backlog

Hey team! Đây là backlog của dự án devLaunch để chúng ta track các task và features sắp tới.

## Product Backlog

- [ ] **Đọc log terminal qua MCP**
  - **Description**: Hỗ trợ đọc/stream log terminal của các services đang chạy trực tiếp thông qua MCP server.
  - **Context**: Cho phép các AI Coding Assistant dễ dàng theo dõi đầu ra của các tiến trình đang chạy mà không cần xem thủ công trên terminal hoặc GUI.
  - **Status**: [ ] To Do
- [ ] **Tự động cập nhật kết quả trên GUI khi MCP thay đổi nội dung (Không cần reload)**
  - **Description**: Khi các MCP tool thực hiện thay đổi dữ liệu/cấu hình (ví dụ: thêm/xóa/sửa services), giao diện GUI của DevLaunch phải tự động phản hồi và cập nhật realtime mà không cần restart hay reload phần mềm.
  - **Context**: Nâng cao trải nghiệm đồng bộ GUI Sync tức thì, giúp dữ liệu luôn đồng nhất giữa AI và UI.
  - **Status**: [ ] To Do
- [ ] **Nâng cấp Console Debugging cho AI Coding Workflows**
  - **Description**: Nâng cấp terminal console của DevLaunch từ một trình xem log đơn giản thành một debugging console thân thiện với AI. Hỗ trợ hiển thị Execution Context Banner, Run Dividers, Trigger Sources, Port Conflict Helpers, nút Copy AI Context, và bộ lọc lỗi.
  - **Specification**: Chi tiết xem tại [Console Upgrade Spec](./console-upgrade-spec.md).
  - **Status**: [ ] To Do


