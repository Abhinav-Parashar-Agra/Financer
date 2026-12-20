/**
 * FICTIONAL demonstration dataset — mirror of the Day 1 frontend demo seed.
 *
 * Everything here is invented for product demonstration (example.com links,
 * fictional names and merchants). It contains no real financial information.
 * Do not add personal transactions, real balances or account numbers.
 */

export const DEMO_TODAY = '2026-12-19';
export const DEMO_CURRENT_PERIOD_KEY = '2026-12';
export const DEMO_PERIOD_KEYS = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'] as const;
export const DEMO_PREHISTORY_CLOSED_PERIOD_KEYS = ['2026-07', '2026-08'] as const;

/** Opening snapshots (rupees). July/August chain into September 2026 (₹12,500). */
export const DEMO_OPENING_BANK_RUPEES: Record<string, number> = {
  '2026-07': 25_200,
  '2026-08': 18_700,
  '2026-09': 12_500,
  '2026-10': 19_650,
  '2026-11': 29_950,
  '2026-12': 36_900,
};

export const DEMO_BUDGET_PERIOD_KEYS = ['2026-09', '2026-10', '2026-11', '2026-12'] as const;

export interface DemoTemplateWishlist {
  key: string;
  name: string;
  priceRupees: number;
  productUrl: string;
  artwork: 'HEADPHONES' | 'KEYBOARD' | 'CAMERA' | 'EARBUDS' | 'LAMP' | 'SNEAKERS' | 'GENERIC';
  createdAt: string;
}

export const DEMO_WISHLIST: DemoTemplateWishlist[] = [
  {
    key: 'dream-sony-xm5',
    name: 'Sony WH-1000XM5 Headphones',
    priceRupees: 29_990,
    productUrl: 'https://www.example.com/products/sony-wh1000xm5',
    artwork: 'HEADPHONES',
    createdAt: '2026-07-10T10:00:00+05:30',
  },
  {
    key: 'dream-keychron-k2',
    name: 'Keychron K2 Mechanical Keyboard',
    priceRupees: 8_999,
    productUrl: 'https://www.example.com/products/keychron-k2',
    artwork: 'KEYBOARD',
    createdAt: '2026-09-18T10:00:00+05:30',
  },
  {
    key: 'dream-instax-mini',
    name: 'Fujifilm Instax Mini 12',
    priceRupees: 7_499,
    productUrl: 'https://www.example.com/products/fujifilm-instax-mini-12',
    artwork: 'CAMERA',
    createdAt: '2026-10-20T10:00:00+05:30',
  },
  {
    key: 'dream-earbuds',
    name: 'Noise-Cancelling Earbuds',
    priceRupees: 4_999,
    productUrl: 'https://www.example.com/products/wireless-earbuds',
    artwork: 'EARBUDS',
    createdAt: '2026-11-16T10:00:00+05:30',
  },
];

export interface DemoContributionSeed {
  key: string;
  bucket: 'dream' | 'big' | 'emergency';
  dreamKey?: string;
  amountRupees: number;
  kind?: 'contribution' | 'withdrawal';
  date: string;
  note: string;
}

export const DEMO_CONTRIBUTIONS: DemoContributionSeed[] = [
  // Dream Savings
  { key: 'con-d01', bucket: 'dream', dreamKey: 'dream-sony-xm5', amountRupees: 1_000, date: '2026-07-12', note: 'Headphones fund' },
  { key: 'con-d02', bucket: 'dream', dreamKey: 'dream-sony-xm5', amountRupees: 1_200, date: '2026-08-14', note: 'Headphones fund' },
  { key: 'con-d03', bucket: 'dream', dreamKey: 'dream-sony-xm5', amountRupees: 800, date: '2026-09-10', note: 'Headphones fund' },
  { key: 'con-d04', bucket: 'dream', dreamKey: 'dream-keychron-k2', amountRupees: 600, date: '2026-09-22', note: 'Keyboard fund' },
  { key: 'con-d05', bucket: 'dream', dreamKey: 'dream-sony-xm5', amountRupees: 700, date: '2026-10-09', note: 'Headphones fund' },
  { key: 'con-d06', bucket: 'dream', dreamKey: 'dream-keychron-k2', amountRupees: 1_000, date: '2026-10-18', note: 'Keyboard fund' },
  { key: 'con-d07', bucket: 'dream', dreamKey: 'dream-instax-mini', amountRupees: 400, date: '2026-10-24', note: 'Camera fund' },
  { key: 'con-d08', bucket: 'dream', dreamKey: 'dream-instax-mini', amountRupees: 700, date: '2026-11-09', note: 'Camera fund' },
  { key: 'con-d09', bucket: 'dream', dreamKey: 'dream-keychron-k2', amountRupees: 600, date: '2026-11-12', note: 'Keyboard fund' },
  { key: 'con-d10', bucket: 'dream', dreamKey: 'dream-sony-xm5', amountRupees: 600, date: '2026-11-15', note: 'Headphones fund' },
  { key: 'con-d11', bucket: 'dream', dreamKey: 'dream-earbuds', amountRupees: 800, date: '2026-11-21', note: 'Earbuds fund' },
  { key: 'con-d12', bucket: 'dream', dreamKey: 'dream-sony-xm5', amountRupees: 1_000, date: '2026-12-06', note: 'Headphones fund' },
  { key: 'con-d13', bucket: 'dream', dreamKey: 'dream-keychron-k2', amountRupees: 700, date: '2026-12-11', note: 'Keyboard fund' },
  { key: 'con-d14', bucket: 'dream', dreamKey: 'dream-sony-xm5', amountRupees: 1_500, date: '2026-12-15', note: 'Headphones fund' },
  { key: 'con-d15', bucket: 'dream', dreamKey: 'dream-instax-mini', amountRupees: 500, date: '2026-12-15', note: 'Camera fund' },
  { key: 'con-d16', bucket: 'dream', dreamKey: 'dream-keychron-k2', amountRupees: 300, date: '2026-12-18', note: 'Keyboard fund' },
  // Big Savings
  { key: 'con-b01', bucket: 'big', amountRupees: 1_500, date: '2026-07-08', note: 'Monthly big-goal contribution' },
  { key: 'con-b02', bucket: 'big', amountRupees: 2_000, date: '2026-08-10', note: 'Monthly big-goal contribution' },
  { key: 'con-b03', bucket: 'big', amountRupees: 2_500, date: '2026-09-07', note: 'Monthly big-goal contribution' },
  { key: 'con-b04', bucket: 'big', amountRupees: 4_000, date: '2026-10-07', note: 'Freelance payout share' },
  { key: 'con-b05', bucket: 'big', amountRupees: 4_500, date: '2026-11-06', note: 'Monthly big-goal contribution' },
  { key: 'con-b06', bucket: 'big', amountRupees: 1_200, date: '2026-12-07', note: 'Monthly big-goal contribution' },
  { key: 'con-b07', bucket: 'big', amountRupees: 800, date: '2026-12-17', note: 'Leftover allowance top-up' },
  // Emergency Fund
  { key: 'con-e01', bucket: 'emergency', amountRupees: 4_000, date: '2026-07-05', note: 'Starting the safety net' },
  { key: 'con-e02', bucket: 'emergency', amountRupees: 3_000, date: '2026-08-06', note: 'Monthly safety top-up' },
  { key: 'con-e03', bucket: 'emergency', amountRupees: 3_500, date: '2026-09-05', note: 'Monthly safety top-up' },
  { key: 'con-e04', bucket: 'emergency', amountRupees: 2_800, date: '2026-10-12', note: 'Monthly safety top-up' },
  { key: 'con-w01', bucket: 'emergency', amountRupees: 2_000, kind: 'withdrawal', date: '2026-10-20', note: 'Clinic visit & medicines' },
  { key: 'con-e05', bucket: 'emergency', amountRupees: 4_000, date: '2026-11-08', note: 'Monthly safety top-up' },
  { key: 'con-e06', bucket: 'emergency', amountRupees: 1_500, date: '2026-12-05', note: 'Start-of-cycle safety buffer' },
  { key: 'con-e07', bucket: 'emergency', amountRupees: 1_500, date: '2026-12-14', note: 'Mid-cycle top-up' },
];

export interface DemoLedgerSeed {
  key: string;
  type: 'credit' | 'debit';
  category: string;
  description: string;
  counterparty: string;
  amountRupees: number;
  date: string;
}

export const DEMO_LEDGER: DemoLedgerSeed[] = [
  // September 2026 (4 Sep – 3 Oct): credits ₹25,000, debits ₹10,450
  { key: 'sep-c1', type: 'credit', category: 'allowance', description: 'Monthly allowance', counterparty: 'Papa', amountRupees: 25_000, date: '2026-09-05' },
  { key: 'sep-d0', type: 'debit', category: 'travel', description: 'Monthly bus pass', counterparty: 'City Bus', amountRupees: 1_200, date: '2026-09-05' },
  { key: 'sep-d1', type: 'debit', category: 'zomato', description: 'Sunday biryani bowl', counterparty: 'Zomato', amountRupees: 420, date: '2026-09-06' },
  { key: 'sep-d2', type: 'debit', category: 'canteen', description: 'Canteen lunch with batchmates', counterparty: 'Campus canteen', amountRupees: 420, date: '2026-09-05' },
  { key: 'sep-d3', type: 'debit', category: 'shopping', description: 'Backpack for semester', counterparty: 'Amazon', amountRupees: 1_299, date: '2026-09-08' },
  { key: 'sep-d4', type: 'debit', category: 'canteen', description: 'Snacks after lab', counterparty: 'Campus canteen', amountRupees: 360, date: '2026-09-09' },
  { key: 'sep-d5', type: 'debit', category: 'miscellaneous', description: 'Lab manual & printouts', counterparty: 'Campus Xerox', amountRupees: 1_499, date: '2026-09-11' },
  { key: 'sep-d6', type: 'debit', category: 'shopping', description: 'Water bottle & lunchbox', counterparty: 'Flipkart', amountRupees: 599, date: '2026-09-12' },
  { key: 'sep-d7', type: 'debit', category: 'zomato', description: 'Late-night momos', counterparty: 'Zomato', amountRupees: 280, date: '2026-09-13' },
  { key: 'sep-d8', type: 'debit', category: 'canteen', description: 'Hostel farewell treat', counterparty: 'Campus canteen', amountRupees: 780, date: '2026-09-15' },
  { key: 'sep-d9', type: 'debit', category: 'entertainment', description: 'Campus fest concert pass', counterparty: 'Cultural Fest', amountRupees: 900, date: '2026-09-19' },
  { key: 'sep-d10', type: 'debit', category: 'zomato', description: 'Pizza study break', counterparty: 'Zomato', amountRupees: 540, date: '2026-09-20' },
  { key: 'sep-d11', type: 'debit', category: 'travel', description: 'Auto to railway station', counterparty: 'Auto', amountRupees: 500, date: '2026-09-21' },
  { key: 'sep-d12', type: 'debit', category: 'miscellaneous', description: 'Laundry pickup', counterparty: 'UClean', amountRupees: 401, date: '2026-09-22' },
  { key: 'sep-d13', type: 'debit', category: 'shopping', description: 'Phone case & cable', counterparty: 'Amazon', amountRupees: 502, date: '2026-09-25' },
  { key: 'sep-d14', type: 'debit', category: 'entertainment', description: 'Gaming top-up', counterparty: 'Steam', amountRupees: 450, date: '2026-09-27' },
  { key: 'sep-d15', type: 'debit', category: 'entertainment', description: 'Movie rental', counterparty: 'Prime Video', amountRupees: 300, date: '2026-09-29' },

  // October 2026 (4 Oct – 3 Nov): credits ₹29,800, debits ₹12,600
  { key: 'oct-c1', type: 'credit', category: 'allowance', description: 'Monthly allowance', counterparty: 'Papa', amountRupees: 25_000, date: '2026-10-05' },
  { key: 'oct-d1', type: 'debit', category: 'travel', description: 'Metro card recharge', counterparty: 'Delhi Metro', amountRupees: 500, date: '2026-10-06' },
  { key: 'oct-d2', type: 'debit', category: 'canteen', description: 'Lunch after practical', counterparty: 'Campus canteen', amountRupees: 420, date: '2026-10-06' },
  { key: 'oct-d3', type: 'debit', category: 'zomato', description: 'Family pizza night', counterparty: 'Zomato', amountRupees: 650, date: '2026-10-08' },
  { key: 'oct-d4', type: 'debit', category: 'miscellaneous', description: 'Stationery & printouts', counterparty: 'Campus Xerox', amountRupees: 999, date: '2026-10-09' },
  { key: 'oct-d5', type: 'debit', category: 'shopping', description: 'Winter hoodie', counterparty: 'Myntra', amountRupees: 1_499, date: '2026-10-10' },
  { key: 'oct-d6', type: 'debit', category: 'entertainment', description: 'Stand-up comedy show', counterparty: 'Laugh Club', amountRupees: 800, date: '2026-10-11' },
  { key: 'oct-d7', type: 'debit', category: 'shopping', description: 'Study desk lamp', counterparty: 'Amazon', amountRupees: 899, date: '2026-10-14' },
  { key: 'oct-d8', type: 'debit', category: 'canteen', description: "Friends' chai break", counterparty: 'Campus canteen', amountRupees: 560, date: '2026-10-15' },
  { key: 'oct-c2', type: 'credit', category: 'freelance', description: 'Campus poster illustrations', counterparty: 'Design Circle', amountRupees: 4_500, date: '2026-10-16' },
  { key: 'oct-d9', type: 'debit', category: 'zomato', description: 'Hostel dinner order', counterparty: 'Zomato', amountRupees: 720, date: '2026-10-17' },
  { key: 'oct-d10', type: 'debit', category: 'entertainment', description: 'Gaming season pass', counterparty: 'Steam', amountRupees: 500, date: '2026-10-19' },
  { key: 'oct-d11', type: 'debit', category: 'travel', description: 'Train ticket home', counterparty: 'IRCTC', amountRupees: 1_100, date: '2026-10-21' },
  { key: 'oct-c3', type: 'credit', category: 'refund', description: 'UPI cashback', counterparty: 'Demo Bank', amountRupees: 300, date: '2026-10-22' },
  { key: 'oct-d12', type: 'debit', category: 'travel', description: 'Cab share to station', counterparty: 'Uber', amountRupees: 600, date: '2026-10-22' },
  { key: 'oct-d13', type: 'debit', category: 'miscellaneous', description: 'Laundry pickup', counterparty: 'UClean', amountRupees: 401, date: '2026-10-23' },
  { key: 'oct-d14', type: 'debit', category: 'zomato', description: 'Sunday brunch box', counterparty: 'Zomato', amountRupees: 730, date: '2026-10-25' },
  { key: 'oct-d15', type: 'debit', category: 'miscellaneous', description: 'Mobile recharge', counterparty: 'Jio', amountRupees: 400, date: '2026-10-25' },
  { key: 'oct-d16', type: 'debit', category: 'shopping', description: 'Sketch pens & journal', counterparty: 'Flipkart', amountRupees: 702, date: '2026-10-26' },
  { key: 'oct-d17', type: 'debit', category: 'canteen', description: 'Canteen dinner treat', counterparty: 'Campus canteen', amountRupees: 820, date: '2026-10-27' },
  { key: 'oct-d18', type: 'debit', category: 'entertainment', description: 'Movie night rental', counterparty: 'Prime Video', amountRupees: 300, date: '2026-10-28' },

  // November 2026 (4 Nov – 3 Dec): credits ₹32,450, debits ₹14,300
  { key: 'nov-c1', type: 'credit', category: 'allowance', description: 'Monthly allowance', counterparty: 'Papa', amountRupees: 25_000, date: '2026-11-05' },
  { key: 'nov-d1', type: 'debit', category: 'canteen', description: 'Chai & samosa', counterparty: 'Campus canteen', amountRupees: 300, date: '2026-11-06' },
  { key: 'nov-d2', type: 'debit', category: 'zomato', description: 'Exam-week biryani', counterparty: 'Zomato', amountRupees: 540, date: '2026-11-08' },
  { key: 'nov-d3', type: 'debit', category: 'travel', description: 'Metro card recharge', counterparty: 'Delhi Metro', amountRupees: 300, date: '2026-11-10' },
  { key: 'nov-d4', type: 'debit', category: 'shopping', description: 'Puffer jacket', counterparty: 'Myntra', amountRupees: 1_799, date: '2026-11-11' },
  { key: 'nov-d5', type: 'debit', category: 'canteen', description: 'Lunch with seniors', counterparty: 'Campus canteen', amountRupees: 450, date: '2026-11-13' },
  { key: 'nov-d6', type: 'debit', category: 'entertainment', description: 'Campus fest concert pass', counterparty: 'Cultural Fest', amountRupees: 1_200, date: '2026-11-14' },
  { key: 'nov-d7', type: 'debit', category: 'zomato', description: 'Pizza with project team', counterparty: 'Zomato', amountRupees: 610, date: '2026-11-16' },
  { key: 'nov-c2', type: 'credit', category: 'freelance', description: 'Event identity design', counterparty: 'Campus E-Cell', amountRupees: 7_200, date: '2026-11-17' },
  { key: 'nov-d8', type: 'debit', category: 'miscellaneous', description: 'Semester exam fee', counterparty: 'College accounts', amountRupees: 1_200, date: '2026-11-18' },
  { key: 'nov-d9', type: 'debit', category: 'shopping', description: 'Running shoes', counterparty: 'Flipkart', amountRupees: 1_299, date: '2026-11-19' },
  { key: 'nov-d10', type: 'debit', category: 'canteen', description: 'Canteen treat', counterparty: 'Campus canteen', amountRupees: 600, date: '2026-11-20' },
  { key: 'nov-d11', type: 'debit', category: 'entertainment', description: 'Arcade night', counterparty: 'GameZone', amountRupees: 600, date: '2026-11-21' },
  { key: 'nov-d12', type: 'debit', category: 'zomato', description: 'Late-night burger meal', counterparty: 'Zomato', amountRupees: 700, date: '2026-11-22' },
  { key: 'nov-d13', type: 'debit', category: 'miscellaneous', description: 'Mobile recharge', counterparty: 'Jio', amountRupees: 500, date: '2026-11-23' },
  { key: 'nov-c3', type: 'credit', category: 'refund', description: 'Bill cashback', counterparty: 'Demo Bank', amountRupees: 250, date: '2026-11-24' },
  { key: 'nov-d14', type: 'debit', category: 'shopping', description: 'Books & notebooks', counterparty: 'Amazon', amountRupees: 802, date: '2026-11-25' },
  { key: 'nov-d15', type: 'debit', category: 'travel', description: 'Bus ticket home', counterparty: 'State Roadways', amountRupees: 900, date: '2026-11-27' },
  { key: 'nov-d16', type: 'debit', category: 'zomato', description: 'Momos & shakes', counterparty: 'Zomato', amountRupees: 500, date: '2026-11-28' },
  { key: 'nov-d17', type: 'debit', category: 'travel', description: 'Auto fare', counterparty: 'Auto', amountRupees: 450, date: '2026-11-28' },
  { key: 'nov-d18', type: 'debit', category: 'entertainment', description: 'Game DLC', counterparty: 'Steam', amountRupees: 350, date: '2026-11-29' },
  { key: 'nov-d19', type: 'debit', category: 'canteen', description: 'Post-exam snacks', counterparty: 'Campus canteen', amountRupees: 600, date: '2026-11-30' },
  { key: 'nov-d20', type: 'debit', category: 'miscellaneous', description: 'Medicines & thermometer', counterparty: 'Apollo Pharmacy', amountRupees: 600, date: '2026-11-30' },

  // December 2026 (4 Dec – 3 Jan): credits ₹33,920, debits ₹12,110
  { key: 'dec-c1', type: 'credit', category: 'allowance', description: 'Monthly allowance', counterparty: 'Papa', amountRupees: 25_000, date: '2026-12-05' },
  { key: 'dec-d01', type: 'debit', category: 'canteen', description: 'Lunch with friends', counterparty: 'Campus canteen', amountRupees: 240, date: '2026-12-05' },
  { key: 'dec-d02', type: 'debit', category: 'zomato', description: 'Late-night biryani order', counterparty: 'Zomato', amountRupees: 460, date: '2026-12-06' },
  { key: 'dec-d03', type: 'debit', category: 'miscellaneous', description: 'Mobile recharge', counterparty: 'Jio', amountRupees: 299, date: '2026-12-06' },
  { key: 'dec-d04', type: 'debit', category: 'shopping', description: 'Oversized hoodie', counterparty: 'Myntra', amountRupees: 1_799, date: '2026-12-07' },
  { key: 'dec-d05', type: 'debit', category: 'canteen', description: 'Chai & bread pakoda', counterparty: 'Campus canteen', amountRupees: 160, date: '2026-12-08' },
  { key: 'dec-d06', type: 'debit', category: 'entertainment', description: 'Movie night — IMAX', counterparty: 'PVR Cinemas', amountRupees: 680, date: '2026-12-08' },
  { key: 'dec-d07', type: 'debit', category: 'travel', description: 'Metro card recharge', counterparty: 'Delhi Metro', amountRupees: 500, date: '2026-12-09' },
  { key: 'dec-d08', type: 'debit', category: 'zomato', description: 'Paneer wrap combo', counterparty: 'Zomato', amountRupees: 320, date: '2026-12-09' },
  { key: 'dec-d09', type: 'debit', category: 'canteen', description: 'Rajma chawal thali', counterparty: 'Campus canteen', amountRupees: 280, date: '2026-12-10' },
  { key: 'dec-d10', type: 'debit', category: 'miscellaneous', description: 'Photocopy of notes', counterparty: 'Campus Xerox', amountRupees: 80, date: '2026-12-10' },
  { key: 'dec-d11', type: 'debit', category: 'shopping', description: 'Study desk lamp', counterparty: 'Amazon', amountRupees: 849, date: '2026-12-11' },
  { key: 'dec-c2', type: 'credit', category: 'freelance', description: 'Landing page design', counterparty: 'Studio Nine', amountRupees: 8_500, date: '2026-12-12' },
  { key: 'dec-d12', type: 'debit', category: 'zomato', description: 'Study-night pizza', counterparty: 'Zomato', amountRupees: 640, date: '2026-12-12' },
  { key: 'dec-d13', type: 'debit', category: 'canteen', description: 'Cold coffee & fries', counterparty: 'Campus canteen', amountRupees: 190, date: '2026-12-13' },
  { key: 'dec-d14', type: 'debit', category: 'entertainment', description: 'Spotify Student plan', counterparty: 'Spotify', amountRupees: 119, date: '2026-12-13' },
  { key: 'dec-d15', type: 'debit', category: 'travel', description: 'Cab back to hostel', counterparty: 'Uber', amountRupees: 260, date: '2026-12-14' },
  { key: 'dec-d16', type: 'debit', category: 'miscellaneous', description: 'Laundry pickup', counterparty: 'UClean', amountRupees: 240, date: '2026-12-14' },
  { key: 'dec-d17', type: 'debit', category: 'zomato', description: 'Cold coffee & sandwich', counterparty: 'Zomato', amountRupees: 330, date: '2026-12-15' },
  { key: 'dec-d18', type: 'debit', category: 'entertainment', description: 'Bowling with hostel crew', counterparty: 'Bling Bowling', amountRupees: 712, date: '2026-12-15' },
  { key: 'dec-d19', type: 'debit', category: 'canteen', description: 'Batch lunch treat', counterparty: 'Campus canteen', amountRupees: 420, date: '2026-12-16' },
  { key: 'dec-d20', type: 'debit', category: 'travel', description: 'Home trip train ticket', counterparty: 'IRCTC', amountRupees: 1_240, date: '2026-12-16' },
  { key: 'dec-c3', type: 'credit', category: 'refund', description: 'UPI cashback', counterparty: 'Demo Bank', amountRupees: 420, date: '2026-12-16' },
  { key: 'dec-d21', type: 'debit', category: 'shopping', description: 'Running shoes', counterparty: 'Flipkart', amountRupees: 952, date: '2026-12-17' },
  { key: 'dec-d22', type: 'debit', category: 'canteen', description: 'Brunch after lab', counterparty: 'Campus canteen', amountRupees: 250, date: '2026-12-18' },
  { key: 'dec-d23', type: 'debit', category: 'entertainment', description: 'Indie game bundle', counterparty: 'Steam', amountRupees: 229, date: '2026-12-18' },
  { key: 'dec-d24', type: 'debit', category: 'zomato', description: 'Momos craving', counterparty: 'Zomato', amountRupees: 300, date: '2026-12-18' },
  { key: 'dec-d25', type: 'debit', category: 'canteen', description: 'Chole bhature breakfast', counterparty: 'Campus canteen', amountRupees: 200, date: '2026-12-19' },
  { key: 'dec-d26', type: 'debit', category: 'miscellaneous', description: 'Cold medicine & lozenges', counterparty: 'Apollo Pharmacy', amountRupees: 361, date: '2026-12-19' },
];

export const DEMO_USER = {
  email: 'aarav.mehta@example.com',
  fullName: 'Aarav Mehta',
  college: 'Sunrise Institute of Technology (demo)',
  course: 'B.Tech, Computer Science · 3rd year',
  timezone: 'Asia/Kolkata',
  bankAccountName: 'Student Savings Account',
  institutionLabel: 'Demo Bank · Fictional',
  currency: 'INR',
} as const;

export const DEMO_BIG_TARGET_RUPEES = 60_000;
