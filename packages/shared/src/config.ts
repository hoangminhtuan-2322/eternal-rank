export const project = Object.freeze({
  name: 'EXTERNAL RANK', version: '1.0.0', phase: 'official-release',
  style: 'Anime Fantasy', languages: ['vi', 'en'] as const,
  maxPlayers: 50, access: 'invite-only', budgetVnd: 0,
  deployment: 'manual-approval', timezone: 'UTC',
});
export type Locale = typeof project.languages[number];
export const messages = {
  vi: { release: 'Bản phát hành chính thức', sceneUnavailable: 'Không thể khởi tạo đồ họa. Giao diện vẫn sử dụng được.', phase: 'Trạng thái máy chủ', heading: 'Vươn tới đỉnh cao', sub: 'Mỗi huyền thoại đều có một khởi đầu.', preview: 'Dùng mã mời để tạo tài khoản và lưu tiến trình nhân vật.', status: 'Máy chủ', checking: 'Đang kiểm tra', online: 'API đã phản hồi', offline: 'API chưa kết nối', retry: 'Kiểm tra lại', world: 'Thế giới khởi nguyên', next: 'Tính năng hiện có', modules: ['Nhân vật', 'Chiến đấu', 'Vũ khí', 'Shop', 'Leo tháp', 'Đấu trường', 'BXH', 'Nhiệm vụ'], invite: 'Tối đa 50 tài khoản · Đăng ký bằng mã mời' },
  en: { release: 'Official release', sceneUnavailable: 'Graphics could not start. The interface is still available.', phase: 'Server status', heading: 'Rise to the summit', sub: 'Every legend has a beginning.', preview: 'Use an invitation code to create an account and save your character progress.', status: 'Server', checking: 'Checking', online: 'API responded', offline: 'API unavailable', retry: 'Check again', world: 'Origin World', next: 'Available features', modules: ['Character', 'Combat', 'Weapons', 'Shop', 'Tower', 'Arena', 'Rankings', 'Quests'], invite: 'Up to 50 accounts · Registration by invitation' },
} as const;
