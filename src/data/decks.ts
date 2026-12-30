import type { LocalSignatureCard } from './maps/types';

export const CLASSIC_CHANCE_DECK: LocalSignatureCard[] = [
  { id: 'ch-go', titleVi: 'Tiến Về Bắt Đầu', titleEn: 'Advance to GO', descVi: 'Di chuyển thẳng về ô Bắt Đầu (GO) và nhận lương.', descEn: 'Advance directly to GO and collect salary.', isNegative: false, effect: { kind: 'move_to_go' } },
  { id: 'ch-div', titleVi: 'Cổ Tức Ngân Hàng', titleEn: 'Bank Dividend', descVi: 'Ngân hàng trả cho bạn $100 cổ tức.', descEn: 'Bank pays you dividend of $100.', isNegative: false, effect: { kind: 'cash', amount: 100 } },
  { id: 'ch-jailfree', titleVi: 'Thẻ Thoát Tù Miễn Phí', titleEn: 'Get Out of Jail Free', descVi: 'Giữ thẻ này để rời Nhà Tù bất cứ lúc nào.', descEn: 'Keep this card to leave Jail free.', isNegative: false, effect: { kind: 'jail_free_card' } },
  { id: 'ch-gotojail', titleVi: 'Trát Bắt Giữ!', titleEn: 'Go Directly to Jail', descVi: 'Vào thẳng Nhà Tù, không đi qua Bắt Đầu.', descEn: 'Go directly to Jail. Do not pass GO.', isNegative: true, effect: { kind: 'go_to_jail' } },
  { id: 'ch-repair', titleVi: 'Bảo Trì Hạ Tầng', titleEn: 'General Repairs', descVi: 'Đóng $25 cho mỗi nhà và $100 cho mỗi khách sạn.', descEn: 'Pay $25 per house and $100 per hotel.', isNegative: true, effect: { kind: 'repair', perHouse: 25, perHotel: 100 } },
  { id: 'ch-speed', titleVi: 'Phạt Quá Tốc Độ', titleEn: 'Speeding Fine', descVi: 'Nộp phạt $50 vào quỹ.', descEn: 'Pay a $50 fine.', isNegative: true, effect: { kind: 'cash', amount: -50 } },
  { id: 'ch-chair', titleVi: 'Chủ Tịch Hội Đồng', titleEn: 'Chairman of the Board', descVi: 'Trả mỗi người chơi khác $50.', descEn: 'Pay each other player $50.', isNegative: true, effect: { kind: 'cash_all_others', amount: -50 } },
  { id: 'ch-loan', titleVi: 'Khoản Vay Đáo Hạn', titleEn: 'Building Loan Matures', descVi: 'Nhận ngay $150 tiền giải ngân.', descEn: 'Collect $150 maturing investment.', isNegative: false, effect: { kind: 'cash', amount: 150 } },
];

export const CLASSIC_COMMUNITY_DECK: LocalSignatureCard[] = [
  { id: 'cc-err', titleVi: 'Ngân Hàng Nhầm Lẫn Có Lợi', titleEn: 'Bank Error in Your Favor', descVi: 'Nhận ngay $200 vào tài khoản.', descEn: 'Collect $200.', isNegative: false, effect: { kind: 'cash', amount: 200 } },
  { id: 'cc-med', titleVi: 'Chi Phí Y Tế', titleEn: 'Doctor’s Fee', descVi: 'Trả $50 viện phí.', descEn: 'Pay $50 fee.', isNegative: true, effect: { kind: 'cash', amount: -50 } },
  { id: 'cc-stock', titleVi: 'Chốt Lời Cổ Phiếu', titleEn: 'Sale of Stock', descVi: 'Bạn nhận $100 lợi nhuận đầu tư.', descEn: 'Collect $100 from stock sale.', isNegative: false, effect: { kind: 'cash', amount: 100 } },
  { id: 'cc-jailfree', titleVi: 'Đặc Xá Tòa Án', titleEn: 'Get Out of Jail Free', descVi: 'Giữ thẻ này để rời Nhà Tù miễn phí.', descEn: 'Keep to leave Jail free.', isNegative: false, effect: { kind: 'jail_free_card' } },
  { id: 'cc-bday', titleVi: 'Sinh Nhật Thương Nhân', titleEn: 'Grand Celebration', descVi: 'Mỗi đối thủ mừng bạn $30.', descEn: 'Collect $30 from every opponent.', isNegative: false, effect: { kind: 'cash_all_others', amount: 30 } },
  { id: 'cc-taxref', titleVi: 'Hoàn Thuế Thu Nhập', titleEn: 'Tax Refund', descVi: 'Nhận hoàn thuế $75.', descEn: 'Collect $75 tax refund.', isNegative: false, effect: { kind: 'cash', amount: 75 } },
  { id: 'cc-hosp', titleVi: 'Phí Tu Bổ Đô Thị', titleEn: 'Street Repairs', descVi: 'Đóng $40 mỗi nhà, $115 mỗi khách sạn.', descEn: 'Pay $40 per house, $115 per hotel.', isNegative: true, effect: { kind: 'repair', perHouse: 40, perHotel: 115 } },
  { id: 'cc-beauty', titleVi: 'Giải Nhì Thương Hiệu', titleEn: 'Brand Excellence Award', descVi: 'Nhận thưởng $80.', descEn: 'Collect $80 prize.', isNegative: false, effect: { kind: 'cash', amount: 80 } },
];
