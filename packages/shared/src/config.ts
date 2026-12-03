export const project = Object.freeze({
  name: 'ETERNAL RANK', version: '0.7.0', phase: 'Quest & Infinity Tower',
  style: 'Anime Fantasy', languages: ['vi', 'en'] as const,
  maxPlayers: 50, access: 'invite-only', budgetVnd: 0,
  deployment: 'manual-approval', timezone: 'UTC',
});
export type Locale = typeof project.languages[number];
export const messages = {
  vi: { sceneUnavailable: 'Không thể khởi tạo đồ họa. Giao diện vẫn sử dụng được.', phase: 'Nhiệm vụ & Tháp Vô Tận', heading: 'Vươn tới đỉnh cao', sub: 'Mỗi huyền thoại đều có một khởi đầu.', preview: 'Bản thử nghiệm nhiệm vụ — hành trình và Tháp Vô Tận', status: 'Máy chủ', checking: 'Đang kiểm tra', online: 'API đã phản hồi', offline: 'API chưa kết nối', retry: 'Kiểm tra lại', world: 'Thế giới khởi nguyên', next: 'Hệ thống sắp phát triển', modules: ['Nhân vật', 'Chiến đấu', 'Vũ khí', 'Shop', 'Leo tháp', 'Đấu trường', 'BXH', 'Nhiệm vụ'], invite: 'Cộng đồng riêng · 50 người · Mã mời' },
  en: { sceneUnavailable: 'Graphics could not start. The interface is still available.', phase: 'Quest & Infinity Tower', heading: 'Rise to the summit', sub: 'Every legend has a beginning.', preview: 'Quest preview — journey and Infinity Tower', status: 'Server', checking: 'Checking', online: 'API responded', offline: 'API unavailable', retry: 'Check again', world: 'Origin World', next: 'Planned systems', modules: ['Character', 'Combat', 'Weapons', 'Shop', 'Tower', 'Arena', 'Rankings', 'Quests'], invite: 'Private community · 50 players · Invitation only' },
} as const;
