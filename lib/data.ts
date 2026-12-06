import { Trip } from './types'

export const initialTrips = [
  {
    id: 'tokyo-sakura-2026',
    title: '2026 東京櫻花季之行',
    startDate: '2026-03-25',
    endDate: '2026-04-02',
    status: 'planning',
    coverImage: 'https://images.unsplash.com/photo-1528360983277-13d401cdc186?auto=format&fit=crop&w=1200&q=85',
    budget: { total: 200000 },
    dailyItinerary: [
      { day: 1, date: '2026-03-25', weather: { kind: 'sunny', label: '晴天', low: 12, high: 20, location: '東京' }, activities: [
        { id: 'a1', time: '10:00', type: 'Sightseeing', location: '淺草寺', note: '先到雷門拍照，沿仲見世通慢慢散步。', cost: 0 },
        { id: 'a2', time: '12:30', type: 'Food', location: '一蘭拉麵 淺草店', note: '避開尖峰時段，點經典豚骨拉麵。', cost: 1500 },
        { id: 'a3', time: '15:00', type: 'Sightseeing', location: '隅田公園', note: '沿著河畔欣賞櫻花與晴空塔。', cost: 0 },
      ] },
      { day: 2, date: '2026-03-26', weather: { kind: 'cloudy', label: '多雲', low: 11, high: 18, location: '東京' }, activities: [
        { id: 'a4', time: '09:30', type: 'Transport', location: '東京地鐵一日券', note: '今天以銀座與表參道為主。', cost: 800 },
        { id: 'a5', time: '11:00', type: 'Sightseeing', location: '明治神宮', note: '穿過參道，安排一小時散步。', cost: 0 },
        { id: 'a6', time: '13:30', type: 'Food', location: '築地場外市場', note: '玉子燒與海鮮丼午餐。', cost: 3500 },
      ] },
      { day: 3, date: '2026-03-27', weather: { kind: 'rainy', label: '有雨', low: 10, high: 16, location: '東京' }, activities: [
        { id: 'a7', time: '10:00', type: 'Shopping', location: '澀谷 PARCO', note: '雨天備案，逛選物店與文具。', cost: 12000 },
        { id: 'a8', time: '19:00', type: 'Food', location: '惠比壽居酒屋', note: '預約 4 人座位。', cost: 6500 },
      ] },
      { day: 4, date: '2026-03-28', weather: { kind: 'sunny', label: '晴天', low: 13, high: 21, location: '東京' }, activities: [
        { id: 'a9', time: '08:00', type: 'Transport', location: '新幹線東京站', note: '提早 20 分鐘到月台。', cost: 5000 },
        { id: 'a10', time: '10:30', type: 'Sightseeing', location: '河口湖', note: '安排湖畔咖啡與富士山視角。', cost: 1200 },
      ] },
      { day: 5, date: '2026-03-29', weather: { kind: 'overcast', label: '陰天', low: 12, high: 19, location: '東京' }, activities: [
        { id: 'a11', time: '10:00', type: 'Hotel', location: '淺草旅館寄放行李', note: '中午前完成入住手續。', cost: 18000 },
        { id: 'a12', time: '17:30', type: 'Food', location: '東京晴空塔餐廳', note: '黃昏時段看城市燈光。', cost: 9000 },
      ] },
    ],
    checklist: [
      { id: 'c1', item: '護照、簽證', completed: true },
      { id: 'c2', item: '信用卡、現金', completed: true },
      { id: 'c3', item: '手機、充電器', completed: false },
      { id: 'c4', item: '行李打包', completed: false },
      { id: 'c5', item: '飯店預訂確認', completed: true },
      { id: 'c6', item: '機票確認', completed: true },
      { id: 'c7', item: '常用藥品', completed: false },
      { id: 'c8', item: '相機、記憶卡', completed: false },
      { id: 'c9', item: '雨具', completed: false },
      { id: 'c10', item: '轉接頭', completed: false },
    ],
  },
]
