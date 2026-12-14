const ROUTE_DATA = {
  depot: { name: '京都市役所', position: [35.0116, 135.7681] },
  tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  routes: [
    {
      id: 'mon', day: '月', area: '中京エリア', kind: '燃やすごみ', color: '#c63f48',
      stops: [
        { id: 'manga', name: '京都国際マンガミュージアム', position: [35.0116, 135.7594] },
        { id: 'museum', name: '京都文化博物館', position: [35.0087, 135.7630] },
        { id: 'nishiki', name: '錦市場', position: [35.0050, 135.7648] },
      ],
    },
    {
      id: 'tue', day: '火', area: '東山エリア', kind: '燃やすごみ', color: '#246eb8',
      stops: [
        { id: 'heian', name: '平安神宮', position: [35.0162, 135.7824] },
        { id: 'kyocera', name: '京都市京セラ美術館', position: [35.0129, 135.7829] },
        { id: 'chion', name: '知恩院', position: [35.0068, 135.7832] },
      ],
    },
    {
      id: 'wed', day: '水', area: '上京エリア', kind: '資源ごみ', color: '#147556',
      stops: [
        { id: 'gyoen', name: '京都御苑', position: [35.0254, 135.7630] },
        { id: 'doshisha', name: '同志社大学 今出川校地', position: [35.0295, 135.7606] },
        { id: 'seimei', name: '晴明神社', position: [35.0275, 135.7516] },
      ],
    },
    {
      id: 'thu', day: '木', area: '下京エリア', kind: '燃やすごみ', color: '#a35e12',
      stops: [
        { id: 'kyoto', name: '京都駅', position: [34.9858, 135.7588] },
        { id: 'aquarium', name: '京都水族館', position: [34.9877, 135.7473] },
        { id: 'umekoji', name: '梅小路公園', position: [34.9862, 135.7455] },
      ],
    },
    {
      id: 'fri', day: '金', area: '中京西エリア', kind: '資源ごみ', color: '#7850ad',
      stops: [
        { id: 'castle', name: '二条城', position: [35.0142, 135.7481] },
        { id: 'nijo', name: '二条駅', position: [35.0111, 135.7417] },
        { id: 'mibu', name: '壬生寺', position: [35.0016, 135.7435] },
      ],
    },
  ],
};
