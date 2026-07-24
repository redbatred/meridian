import type { BoundingBox } from "../geo/bounds.js";

export type Continent =
  | "africa"
  | "asia"
  | "europe"
  | "north-america"
  | "south-america"
  | "oceania";

/**
 * A detached piece of a country, such as an island group thousands of
 * kilometres from the mainland.
 *
 * Modelling these separately keeps every bounding box tight. Folding Hawaii and
 * Alaska into one box for the United States would claim most of the Pacific,
 * and country lookup would start answering "United States" for open ocean.
 */
export interface Territory {
  readonly name: string;
  readonly bounds: BoundingBox;
  readonly anchors: readonly (readonly [number, number])[];
}

export interface Country {
  /** ISO 3166-1 alpha-2, lowercase. */
  readonly code: string;
  readonly name: string;
  readonly continent: Continent;
  /** The mainland only. Detached parts live in `territories`. */
  readonly bounds: BoundingBox;
  /**
   * Relative likelihood of being sent here. Loosely tracks how much mapped road
   * a country has, damped so that the United States does not swallow the game.
   */
  readonly weight: number;
  /**
   * Populated points known to sit on or near mapped roads. Sampling happens in
   * a disc around one of these rather than uniformly across the bounding box,
   * which is the difference between landing on a street and landing in an ocean.
   */
  readonly anchors: readonly (readonly [number, number])[];
  readonly territories?: readonly Territory[];
}

/** A country's mainland and each of its detached parts, as uniform regions. */
export interface CountryRegion {
  readonly bounds: BoundingBox;
  readonly anchors: readonly (readonly [number, number])[];
}

export function countryRegions(country: Country): readonly CountryRegion[] {
  if (!country.territories || country.territories.length === 0) {
    return [{ bounds: country.bounds, anchors: country.anchors }];
  }
  return [
    { bounds: country.bounds, anchors: country.anchors },
    ...country.territories.map((territory) => ({
      bounds: territory.bounds,
      anchors: territory.anchors,
    })),
  ];
}

/** Every anchor a country can be sampled at, mainland and territories alike. */
export function countryAnchors(country: Country): readonly (readonly [number, number])[] {
  if (!country.territories || country.territories.length === 0) return country.anchors;
  return [...country.anchors, ...country.territories.flatMap((territory) => territory.anchors)];
}

/**
 * Countries with broad street level imagery coverage.
 *
 * Anchors are deliberately spread across each country rather than clustered on
 * the capital, so a run does not feel like a tour of capital cities.
 */
export const COUNTRIES: readonly Country[] = [
  // ---------------------------------------------------------------- Europe --
  {
    code: "gb", name: "United Kingdom", continent: "europe", weight: 7,
    bounds: { south: 49.9, west: -8.2, north: 60.9, east: 1.8 },
    anchors: [[51.5074, -0.1278], [53.4808, -2.2426], [55.9533, -3.1883], [52.4862, -1.8904], [51.4816, -3.1791], [54.5973, -5.9301], [50.7184, -3.5339], [53.8008, -1.5491], [57.4778, -4.2247], [52.6309, 1.2974]],
  },
  {
    code: "fr", name: "France", continent: "europe", weight: 7,
    bounds: { south: 41.3, west: -5.2, north: 51.1, east: 9.6 },
    anchors: [[48.8566, 2.3522], [43.2965, 5.3698], [45.7640, 4.8357], [43.6047, 1.4442], [47.2184, -1.5536], [48.5734, 7.7521], [44.8378, -0.5792], [43.7102, 7.2620], [49.4432, 1.0999], [45.1885, 5.7245], [47.3220, 5.0415], [42.6976, 9.4508]],
  },
  {
    code: "de", name: "Germany", continent: "europe", weight: 3,
    bounds: { south: 47.2, west: 5.8, north: 55.1, east: 15.1 },
    anchors: [[52.5200, 13.4050], [48.1351, 11.5820], [50.9375, 6.9603], [53.5511, 9.9937], [50.1109, 8.6821], [51.3397, 12.3731], [49.4521, 11.0767], [51.2277, 6.7735], [48.7758, 9.1829], [54.3233, 10.1228]],
  },
  {
    code: "it", name: "Italy", continent: "europe", weight: 6,
    bounds: { south: 36.6, west: 6.6, north: 47.1, east: 18.5 },
    anchors: [[41.9028, 12.4964], [45.4642, 9.1900], [40.8518, 14.2681], [45.4408, 12.3155], [43.7696, 11.2558], [38.1157, 13.3615], [44.4949, 11.3426], [37.5079, 15.0830], [45.0703, 7.6869], [40.6395, 17.9436], [39.2238, 9.1217], [46.4983, 11.3548]],
  },
  {
    code: "es", name: "Spain", continent: "europe", weight: 6,
    bounds: { south: 36.0, west: -9.3, north: 43.8, east: 3.3 },
    anchors: [[40.4168, -3.7038], [41.3851, 2.1734], [39.4699, -0.3763], [37.3891, -5.9845], [43.2630, -2.9350], [36.7213, -4.4214], [42.8782, -8.5448], [39.8628, -4.0273], [41.6488, -0.8891], [37.9922, -1.1307], [39.5696, 2.6502]],
    territories: [
      {
        name: "Canary Islands",
        bounds: { south: 27.6, west: -18.2, north: 29.5, east: -13.3 },
        anchors: [[28.1235, -15.4363], [28.4636, -16.2518], [28.9600, -13.5500], [28.6835, -17.7642]],
      },
    ],
  },
  {
    code: "pt", name: "Portugal", continent: "europe", weight: 3,
    bounds: { south: 36.9, west: -9.6, north: 42.2, east: -6.2 },
    anchors: [[38.7223, -9.1393], [41.1579, -8.6291], [37.0194, -7.9304], [40.2033, -8.4103], [41.5454, -8.4265], [39.7495, -8.8077], [38.5667, -7.9000]],
    territories: [
      {
        name: "Madeira",
        bounds: { south: 32.4, west: -17.3, north: 33.2, east: -16.2 },
        anchors: [[32.6669, -16.9241], [32.7500, -17.1833], [33.0667, -16.3333]],
      },
      {
        name: "Azores",
        bounds: { south: 36.9, west: -31.3, north: 39.8, east: -24.8 },
        anchors: [[37.7412, -25.6756], [38.5333, -28.6333], [38.6500, -27.2167]],
      },
    ],
  },
  {
    code: "nl", name: "Netherlands", continent: "europe", weight: 2.5,
    bounds: { south: 50.7, west: 3.3, north: 53.6, east: 7.2 },
    anchors: [[52.3676, 4.9041], [51.9244, 4.4777], [52.0705, 4.3007], [51.4416, 5.4697], [53.2194, 6.5665], [51.5719, 4.7683], [52.0907, 5.1214], [50.8514, 5.6910]],
  },
  {
    code: "be", name: "Belgium", continent: "europe", weight: 2,
    bounds: { south: 49.4, west: 2.5, north: 51.6, east: 6.5 },
    anchors: [[50.8503, 4.3517], [51.2194, 4.4025], [51.0543, 3.7174], [50.6326, 5.5797], [50.4674, 4.8720], [51.2093, 3.2247]],
  },
  {
    code: "ch", name: "Switzerland", continent: "europe", weight: 2.5,
    bounds: { south: 45.8, west: 5.9, north: 47.9, east: 10.6 },
    anchors: [[47.3769, 8.5417], [46.2044, 6.1432], [46.5197, 6.6323], [46.9480, 7.4474], [47.5596, 7.5886], [46.0037, 8.9511], [46.6863, 7.8632], [46.0207, 7.7491]],
  },
  {
    code: "at", name: "Austria", continent: "europe", weight: 2.5,
    bounds: { south: 46.3, west: 9.5, north: 49.1, east: 17.2 },
    anchors: [[48.2082, 16.3738], [47.0707, 15.4395], [47.8095, 13.0550], [47.2692, 11.4041], [48.3069, 14.2858], [46.6247, 14.3050], [47.5031, 9.7471]],
  },
  {
    code: "pl", name: "Poland", continent: "europe", weight: 3,
    bounds: { south: 49.0, west: 14.1, north: 54.9, east: 24.2 },
    anchors: [[52.2297, 21.0122], [50.0647, 19.9450], [51.1079, 17.0385], [54.3520, 18.6466], [52.4064, 16.9252], [51.7592, 19.4560], [53.4285, 14.5528], [51.2465, 22.5684], [50.2649, 19.0238]],
  },
  {
    code: "cz", name: "Czechia", continent: "europe", weight: 2,
    bounds: { south: 48.5, west: 12.1, north: 51.1, east: 18.9 },
    anchors: [[50.0755, 14.4378], [49.1951, 16.6068], [49.8209, 18.2625], [49.7384, 13.3736], [50.7663, 15.0543], [48.9745, 14.4743]],
  },
  {
    code: "se", name: "Sweden", continent: "europe", weight: 3,
    bounds: { south: 55.3, west: 11.0, north: 69.1, east: 24.2 },
    anchors: [[59.3293, 18.0686], [57.7089, 11.9746], [55.6050, 13.0038], [59.8586, 17.6389], [63.8258, 20.2630], [65.5848, 22.1567], [58.4108, 15.6214], [67.8558, 20.2253], [56.0465, 12.6945]],
  },
  {
    code: "no", name: "Norway", continent: "europe", weight: 3,
    bounds: { south: 57.9, west: 4.6, north: 71.2, east: 31.1 },
    anchors: [[59.9139, 10.7522], [60.3913, 5.3221], [63.4305, 10.3951], [58.9700, 5.7331], [69.6492, 18.9553], [62.4722, 6.1495], [67.2804, 14.4049], [61.1153, 10.4662], [70.6634, 23.6821]],
  },
  {
    code: "fi", name: "Finland", continent: "europe", weight: 2.5,
    bounds: { south: 59.7, west: 20.5, north: 70.1, east: 31.6 },
    anchors: [[60.1699, 24.9384], [61.4978, 23.7610], [60.4518, 22.2666], [65.0121, 25.4651], [62.2426, 25.7473], [66.5039, 25.7294], [63.0951, 21.6165], [61.0587, 28.1887]],
  },
  {
    code: "dk", name: "Denmark", continent: "europe", weight: 2,
    bounds: { south: 54.5, west: 8.0, north: 57.8, east: 15.2 },
    anchors: [[55.6761, 12.5683], [56.1629, 10.2039], [55.4038, 10.4024], [57.0488, 9.9217], [55.7090, 9.5357], [55.2599, 11.7616]],
  },
  {
    code: "ie", name: "Ireland", continent: "europe", weight: 2,
    bounds: { south: 51.4, west: -10.6, north: 55.4, east: -5.9 },
    anchors: [[53.3498, -6.2603], [51.8985, -8.4756], [53.2707, -9.0568], [52.6638, -8.6267], [54.2766, -8.4761], [52.2593, -7.1101]],
  },
  {
    code: "gr", name: "Greece", continent: "europe", weight: 2.5,
    bounds: { south: 34.8, west: 19.3, north: 41.8, east: 28.3 },
    anchors: [[37.9838, 23.7275], [40.6401, 22.9444], [38.2466, 21.7346], [35.3387, 25.1442], [39.6390, 22.4191], [36.3932, 25.4615], [39.6243, 19.9217], [37.0392, 22.1142]],
  },
  {
    code: "ro", name: "Romania", continent: "europe", weight: 2,
    bounds: { south: 43.6, west: 20.2, north: 48.3, east: 29.7 },
    anchors: [[44.4268, 26.1025], [46.7712, 23.6236], [45.7489, 21.2087], [44.1598, 28.6348], [47.1585, 27.6014], [45.6427, 25.5887], [44.3302, 23.7949]],
  },
  {
    code: "hu", name: "Hungary", continent: "europe", weight: 1.5,
    bounds: { south: 45.7, west: 16.1, north: 48.6, east: 22.9 },
    anchors: [[47.4979, 19.0402], [47.5316, 21.6273], [46.2530, 20.1414], [46.0727, 18.2323], [47.6875, 17.6504], [46.9062, 19.6913]],
  },
  {
    code: "ua", name: "Ukraine", continent: "europe", weight: 2,
    bounds: { south: 44.4, west: 22.1, north: 52.4, east: 40.2 },
    anchors: [[50.4501, 30.5234], [49.8397, 24.0297], [46.4825, 30.7233], [49.9935, 36.2304], [48.4647, 35.0462], [46.6354, 32.6169], [48.9226, 24.7111]],
  },
  {
    code: "ru", name: "Russia", continent: "europe", weight: 4,
    bounds: { south: 43.0, west: 27.3, north: 71.0, east: 179.0 },
    anchors: [[55.7558, 37.6173], [59.9311, 30.3609], [56.8389, 60.6057], [55.0084, 82.9357], [43.5855, 39.7231], [54.7388, 55.9721], [48.7080, 44.5133], [56.3269, 44.0059], [52.2896, 104.2806], [43.1155, 131.8855], [64.5401, 40.5433], [45.0355, 38.9753]],
  },
  {
    code: "rs", name: "Serbia", continent: "europe", weight: 1,
    bounds: { south: 42.2, west: 18.8, north: 46.2, east: 23.0 },
    anchors: [[44.7866, 20.4489], [45.2671, 19.8335], [43.3209, 21.8958], [44.0128, 20.9114]],
  },
  {
    code: "hr", name: "Croatia", continent: "europe", weight: 1.5,
    bounds: { south: 42.4, west: 13.5, north: 46.6, east: 19.4 },
    anchors: [[45.8150, 15.9819], [43.5081, 16.4402], [45.3271, 14.4422], [42.6507, 18.0944], [44.8683, 13.8481]],
  },
  {
    code: "bg", name: "Bulgaria", continent: "europe", weight: 1.2,
    bounds: { south: 41.2, west: 22.4, north: 44.2, east: 28.6 },
    anchors: [[42.6977, 23.3219], [42.1354, 24.7453], [43.2141, 27.9147], [42.5048, 27.4626], [43.8356, 25.9657]],
  },
  {
    code: "sk", name: "Slovakia", continent: "europe", weight: 1,
    bounds: { south: 47.7, west: 16.8, north: 49.6, east: 22.6 },
    anchors: [[48.1486, 17.1077], [48.7164, 21.2611], [49.0018, 21.2393], [48.7395, 19.1531]],
  },
  {
    code: "si", name: "Slovenia", continent: "europe", weight: 1,
    bounds: { south: 45.4, west: 13.4, north: 46.9, east: 16.6 },
    anchors: [[46.0569, 14.5058], [46.5547, 15.6459], [45.5469, 13.7294], [46.3683, 14.1146]],
  },
  {
    code: "lt", name: "Lithuania", continent: "europe", weight: 1,
    bounds: { south: 53.9, west: 20.9, north: 56.5, east: 26.9 },
    anchors: [[54.6872, 25.2797], [54.8985, 23.9036], [55.7033, 21.1443], [55.9349, 23.3167]],
  },
  {
    code: "lv", name: "Latvia", continent: "europe", weight: 1,
    bounds: { south: 55.7, west: 20.9, north: 58.1, east: 28.3 },
    anchors: [[56.9496, 24.1052], [56.5100, 21.0136], [55.8747, 26.5362], [57.5397, 25.4275]],
  },
  {
    code: "ee", name: "Estonia", continent: "europe", weight: 1,
    bounds: { south: 57.5, west: 21.8, north: 59.7, east: 28.2 },
    anchors: [[59.4370, 24.7536], [58.3776, 26.7290], [58.3859, 24.4971], [59.3772, 28.1903]],
  },
  {
    code: "is", name: "Iceland", continent: "europe", weight: 1.5,
    bounds: { south: 63.3, west: -24.6, north: 66.6, east: -13.5 },
    anchors: [[64.1466, -21.9426], [65.6885, -18.1262], [63.4194, -19.0060], [65.0783, -22.7069], [64.2539, -15.2082]],
  },
  {
    code: "al", name: "Albania", continent: "europe", weight: 0.8,
    bounds: { south: 39.6, west: 19.2, north: 42.7, east: 21.1 },
    anchors: [[41.3275, 19.8187], [40.4686, 19.4914], [42.0693, 19.5033], [40.6186, 20.7808]],
  },
  {
    code: "me", name: "Montenegro", continent: "europe", weight: 0.6,
    bounds: { south: 41.8, west: 18.4, north: 43.6, east: 20.4 },
    anchors: [[42.4304, 19.2594], [42.2911, 18.8404], [42.7731, 19.1050]],
  },
  {
    code: "mk", name: "North Macedonia", continent: "europe", weight: 0.6,
    bounds: { south: 40.8, west: 20.4, north: 42.4, east: 23.1 },
    anchors: [[41.9981, 21.4254], [41.0297, 21.3292], [41.1172, 20.8016]],
  },
  {
    code: "lu", name: "Luxembourg", continent: "europe", weight: 0.5,
    bounds: { south: 49.4, west: 5.7, north: 50.2, east: 6.6 },
    anchors: [[49.6116, 6.1319], [49.5027, 5.9481], [49.8153, 6.1296]],
  },
  {
    code: "mt", name: "Malta", continent: "europe", weight: 0.5,
    bounds: { south: 35.8, west: 14.1, north: 36.1, east: 14.6 },
    anchors: [[35.8989, 14.5146], [35.9375, 14.3754], [36.0443, 14.2394]],
  },
  {
    code: "fo", name: "Faroe Islands", continent: "europe", weight: 0.5,
    bounds: { south: 61.3, west: -7.7, north: 62.4, east: -6.3 },
    anchors: [[62.0079, -6.7908], [62.2266, -6.5890], [61.5560, -6.8090]],
  },

  // ------------------------------------------------------------------ Asia --
  {
    code: "jp", name: "Japan", continent: "asia", weight: 6,
    bounds: { south: 24.0, west: 122.9, north: 45.6, east: 145.9 },
    anchors: [[35.6762, 139.6503], [34.6937, 135.5023], [43.0618, 141.3545], [33.5904, 130.4017], [35.0116, 135.7681], [38.2682, 140.8694], [34.3853, 132.4553], [26.2124, 127.6809], [36.5613, 136.6562], [31.5966, 130.5571], [37.9161, 139.0364], [33.8416, 132.7657]],
  },
  {
    code: "kr", name: "South Korea", continent: "asia", weight: 2.5,
    bounds: { south: 33.1, west: 125.9, north: 38.6, east: 129.6 },
    anchors: [[37.5665, 126.9780], [35.1796, 129.0756], [35.8714, 128.6014], [35.1595, 126.8526], [36.3504, 127.3845], [33.4996, 126.5312], [37.4563, 126.7052]],
  },
  {
    code: "tw", name: "Taiwan", continent: "asia", weight: 2,
    bounds: { south: 21.9, west: 119.3, north: 25.4, east: 122.1 },
    anchors: [[25.0330, 121.5654], [22.6273, 120.3014], [24.1477, 120.6736], [22.9998, 120.2269], [23.9971, 121.6011], [24.8138, 120.9675]],
  },
  {
    code: "th", name: "Thailand", continent: "asia", weight: 2.5,
    bounds: { south: 5.6, west: 97.3, north: 20.5, east: 105.7 },
    anchors: [[13.7563, 100.5018], [18.7883, 98.9853], [7.8804, 98.3923], [16.4419, 102.8360], [12.5684, 99.9577], [9.1382, 99.3215], [14.9799, 102.0977]],
  },
  {
    code: "my", name: "Malaysia", continent: "asia", weight: 2,
    bounds: { south: 0.8, west: 99.6, north: 7.4, east: 119.3 },
    anchors: [[3.1390, 101.6869], [5.4141, 100.3288], [1.4927, 103.7414], [5.9749, 116.0724], [1.5533, 110.3592], [4.5975, 101.0901], [6.1248, 102.2381]],
  },
  {
    code: "sg", name: "Singapore", continent: "asia", weight: 0.8,
    bounds: { south: 1.2, west: 103.6, north: 1.5, east: 104.1 },
    anchors: [[1.3521, 103.8198], [1.4382, 103.7890], [1.3048, 103.8318]],
  },
  {
    code: "id", name: "Indonesia", continent: "asia", weight: 3,
    bounds: { south: -10.9, west: 95.0, north: 5.9, east: 141.0 },
    anchors: [[-6.2088, 106.8456], [-7.2575, 112.7521], [-6.9175, 107.6191], [-8.6705, 115.2126], [3.5952, 98.6722], [-5.1477, 119.4327], [-7.7956, 110.3695], [-0.9471, 100.4172], [1.4748, 124.8421]],
  },
  {
    code: "ph", name: "Philippines", continent: "asia", weight: 2,
    bounds: { south: 4.6, west: 116.9, north: 21.1, east: 126.6 },
    anchors: [[14.5995, 120.9842], [10.3157, 123.8854], [7.1907, 125.4553], [16.4023, 120.5960], [10.7202, 122.5621], [13.1391, 123.7438], [9.7392, 118.7353]],
  },
  {
    code: "in", name: "India", continent: "asia", weight: 4,
    bounds: { south: 6.7, west: 68.1, north: 35.5, east: 97.4 },
    anchors: [[28.6139, 77.2090], [19.0760, 72.8777], [12.9716, 77.5946], [13.0827, 80.2707], [22.5726, 88.3639], [17.3850, 78.4867], [26.9124, 75.7873], [23.0225, 72.5714], [15.2993, 74.1240], [31.1048, 77.1734], [9.9312, 76.2673], [26.1445, 91.7362]],
  },
  {
    code: "lk", name: "Sri Lanka", continent: "asia", weight: 1,
    bounds: { south: 5.9, west: 79.6, north: 9.9, east: 81.9 },
    anchors: [[6.9271, 79.8612], [7.2906, 80.6337], [9.6615, 80.0255], [6.0535, 80.2210]],
  },
  {
    code: "bd", name: "Bangladesh", continent: "asia", weight: 1.2,
    bounds: { south: 20.7, west: 88.0, north: 26.6, east: 92.7 },
    anchors: [[23.8103, 90.4125], [22.3569, 91.7832], [24.3745, 88.6042], [22.8456, 89.5403]],
  },
  {
    code: "np", name: "Nepal", continent: "asia", weight: 1,
    bounds: { south: 26.3, west: 80.0, north: 30.5, east: 88.2 },
    anchors: [[27.7172, 85.3240], [28.2096, 83.9856], [26.4525, 87.2718], [28.6, 80.6]],
  },
  {
    code: "bt", name: "Bhutan", continent: "asia", weight: 0.6,
    bounds: { south: 26.7, west: 88.7, north: 28.4, east: 92.2 },
    anchors: [[27.4728, 89.6390], [27.4305, 89.4147], [26.8639, 91.5011]],
  },
  {
    code: "mn", name: "Mongolia", continent: "asia", weight: 1,
    bounds: { south: 41.6, west: 87.7, north: 52.2, east: 119.9 },
    anchors: [[47.8864, 106.9057], [49.0347, 104.0444], [43.5708, 104.4250], [48.0056, 91.6419]],
  },
  {
    code: "kz", name: "Kazakhstan", continent: "asia", weight: 1.5,
    bounds: { south: 40.6, west: 46.5, north: 55.4, east: 87.3 },
    anchors: [[43.2220, 76.8512], [51.1605, 71.4704], [42.3417, 69.5901], [47.0945, 51.9238], [50.2839, 57.1670]],
  },
  {
    code: "kg", name: "Kyrgyzstan", continent: "asia", weight: 0.8,
    bounds: { south: 39.2, west: 69.3, north: 43.3, east: 80.3 },
    anchors: [[42.8746, 74.5698], [40.5283, 72.7985], [42.4907, 78.3936]],
  },
  {
    code: "tr", name: "Türkiye", continent: "asia", weight: 3,
    bounds: { south: 35.8, west: 25.7, north: 42.1, east: 44.8 },
    anchors: [[41.0082, 28.9784], [39.9334, 32.8597], [38.4237, 27.1428], [36.8969, 30.7133], [37.0000, 35.3213], [38.7312, 35.4787], [41.0053, 39.7267], [37.9144, 40.2306]],
  },
  {
    code: "il", name: "Israel", continent: "asia", weight: 1.2,
    bounds: { south: 29.4, west: 34.2, north: 33.4, east: 35.9 },
    anchors: [[32.0853, 34.7818], [31.7683, 35.2137], [32.7940, 34.9896], [31.2530, 34.7915], [29.5581, 34.9482]],
  },
  {
    code: "ae", name: "United Arab Emirates", continent: "asia", weight: 1.2,
    bounds: { south: 22.6, west: 51.5, north: 26.1, east: 56.4 },
    anchors: [[25.2048, 55.2708], [24.4539, 54.3773], [25.3463, 55.4209], [25.7895, 55.9432]],
  },
  {
    code: "qa", name: "Qatar", continent: "asia", weight: 0.6,
    bounds: { south: 24.5, west: 50.7, north: 26.2, east: 51.7 },
    anchors: [[25.2854, 51.5310], [25.6804, 50.8479], [25.5, 51.4]],
  },
  {
    code: "jo", name: "Jordan", continent: "asia", weight: 0.8,
    bounds: { south: 29.2, west: 34.9, north: 33.4, east: 39.3 },
    anchors: [[31.9454, 35.9284], [32.5556, 35.8500], [30.3285, 35.4444], [29.5321, 35.0063]],
  },
  {
    code: "vn", name: "Vietnam", continent: "asia", weight: 1.5,
    bounds: { south: 8.2, west: 102.1, north: 23.4, east: 109.5 },
    anchors: [[21.0285, 105.8542], [10.8231, 106.6297], [16.0544, 108.2022], [12.2388, 109.1967], [20.8449, 106.6881]],
  },
  {
    code: "kh", name: "Cambodia", continent: "asia", weight: 0.8,
    bounds: { south: 10.4, west: 102.3, north: 14.7, east: 107.6 },
    anchors: [[11.5564, 104.9282], [13.3671, 103.8448], [10.6104, 103.5296]],
  },
  {
    code: "la", name: "Laos", continent: "asia", weight: 0.7,
    bounds: { south: 13.9, west: 100.1, north: 22.5, east: 107.7 },
    anchors: [[17.9757, 102.6331], [19.8845, 102.1348], [15.1202, 105.7994]],
  },
  {
    code: "hk", name: "Hong Kong", continent: "asia", weight: 0.8,
    bounds: { south: 22.1, west: 113.8, north: 22.6, east: 114.4 },
    anchors: [[22.3193, 114.1694], [22.3964, 114.1095], [22.2793, 114.1628]],
  },
  {
    code: "mo", name: "Macao", continent: "asia", weight: 0.4,
    bounds: { south: 22.1, west: 113.5, north: 22.2, east: 113.6 },
    anchors: [[22.1987, 113.5439], [22.1600, 113.5600]],
  },

  // ---------------------------------------------------------------- Africa --
  {
    code: "za", name: "South Africa", continent: "africa", weight: 3,
    bounds: { south: -34.9, west: 16.4, north: -22.1, east: 32.9 },
    anchors: [[-33.9249, 18.4241], [-26.2041, 28.0473], [-29.8587, 31.0218], [-25.7479, 28.2293], [-33.9608, 25.6022], [-29.0852, 26.1596], [-28.7282, 24.7499], [-31.6340, 29.5372]],
  },
  {
    code: "ke", name: "Kenya", continent: "africa", weight: 1.5,
    bounds: { south: -4.7, west: 33.9, north: 5.0, east: 41.9 },
    anchors: [[-1.2921, 36.8219], [-4.0435, 39.6682], [-0.0917, 34.7680], [0.5143, 35.2698], [-0.4167, 36.9500]],
  },
  {
    code: "tz", name: "Tanzania", continent: "africa", weight: 1.2,
    bounds: { south: -11.7, west: 29.3, north: -0.9, east: 40.4 },
    anchors: [[-6.7924, 39.2083], [-3.3869, 36.6830], [-6.1630, 35.7516], [-6.1659, 39.2026], [-2.5164, 32.9175]],
  },
  {
    code: "ug", name: "Uganda", continent: "africa", weight: 1,
    bounds: { south: -1.5, west: 29.5, north: 4.2, east: 35.0 },
    anchors: [[0.3476, 32.5825], [0.4463, 33.2041], [2.7746, 32.2989], [-0.6072, 30.6545]],
  },
  {
    code: "gh", name: "Ghana", continent: "africa", weight: 1,
    bounds: { south: 4.7, west: -3.3, north: 11.2, east: 1.2 },
    anchors: [[5.6037, -0.1870], [6.6885, -1.6244], [9.4034, -0.8424], [4.9016, -1.7831]],
  },
  {
    code: "ng", name: "Nigeria", continent: "africa", weight: 1.5,
    bounds: { south: 4.2, west: 2.7, north: 13.9, east: 14.7 },
    anchors: [[6.5244, 3.3792], [9.0765, 7.3986], [12.0022, 8.5920], [4.8156, 7.0498], [7.3775, 3.9470]],
  },
  {
    code: "sn", name: "Senegal", continent: "africa", weight: 0.8,
    bounds: { south: 12.3, west: -17.6, north: 16.7, east: -11.3 },
    anchors: [[14.7167, -17.4677], [14.7645, -17.3660], [16.0179, -16.4896], [12.5598, -16.2719]],
  },
  {
    code: "eg", name: "Egypt", continent: "africa", weight: 1.5,
    bounds: { south: 22.0, west: 24.7, north: 31.7, east: 36.9 },
    anchors: [[30.0444, 31.2357], [31.2001, 29.9187], [25.6872, 32.6396], [27.2579, 33.8116], [24.0889, 32.8998]],
  },
  {
    code: "tn", name: "Tunisia", continent: "africa", weight: 0.8,
    bounds: { south: 30.2, west: 7.5, north: 37.6, east: 11.6 },
    anchors: [[36.8065, 10.1815], [35.8256, 10.6084], [34.7406, 10.7603], [33.8869, 9.5375]],
  },
  {
    code: "bw", name: "Botswana", continent: "africa", weight: 1,
    bounds: { south: -26.9, west: 20.0, north: -17.8, east: 29.4 },
    anchors: [[-24.6282, 25.9231], [-21.1670, 27.5077], [-19.9833, 23.4167], [-24.7333, 25.9167]],
  },
  {
    code: "na", name: "Namibia", continent: "africa", weight: 1,
    bounds: { south: -28.9, west: 11.7, north: -16.9, east: 25.3 },
    anchors: [[-22.5597, 17.0832], [-22.9576, 14.5053], [-17.9333, 15.8500], [-26.6486, 15.1594]],
  },
  {
    code: "sz", name: "Eswatini", continent: "africa", weight: 0.5,
    bounds: { south: -27.4, west: 30.8, north: -25.7, east: 32.2 },
    anchors: [[-26.3054, 31.1367], [-26.5225, 31.3000], [-25.9667, 31.1333]],
  },
  {
    code: "ls", name: "Lesotho", continent: "africa", weight: 0.5,
    bounds: { south: -30.7, west: 27.0, north: -28.5, east: 29.5 },
    anchors: [[-29.3151, 27.4869], [-29.4667, 28.0500], [-30.0000, 28.2500]],
  },
  {
    code: "mg", name: "Madagascar", continent: "africa", weight: 0.8,
    bounds: { south: -25.7, west: 43.2, north: -11.9, east: 50.5 },
    anchors: [[-18.8792, 47.5079], [-18.1492, 49.4023], [-23.3500, 43.6667], [-12.2787, 49.2917]],
  },
  {
    code: "re", name: "Réunion", continent: "africa", weight: 0.5,
    bounds: { south: -21.4, west: 55.2, north: -20.8, east: 55.9 },
    anchors: [[-20.8823, 55.4504], [-21.3393, 55.4781], [-21.0096, 55.2708]],
  },
  {
    code: "rw", name: "Rwanda", continent: "africa", weight: 0.6,
    bounds: { south: -2.9, west: 28.8, north: -1.0, east: 30.9 },
    anchors: [[-1.9441, 30.0619], [-1.6947, 29.2372], [-2.5967, 29.7394]],
  },

  // --------------------------------------------------------- North America --
  {
    code: "us", name: "United States", continent: "north-america", weight: 9,
    bounds: { south: 24.4, west: -125.0, north: 49.4, east: -66.9 },
    anchors: [[40.7128, -74.0060], [34.0522, -118.2437], [41.8781, -87.6298], [29.7604, -95.3698], [33.4484, -112.0740], [39.7392, -104.9903], [47.6062, -122.3321], [25.7617, -80.1918], [42.3601, -71.0589], [44.9778, -93.2650], [35.2271, -80.8431], [36.1699, -115.1398], [45.5152, -122.6784], [30.2672, -97.7431], [39.9526, -75.1652], [32.7767, -96.7970], [38.9072, -77.0369], [43.0731, -89.4012], [35.4676, -97.5164], [46.8772, -96.7898], [33.7490, -84.3880], [39.1031, -84.5120], [31.7619, -106.4850], [40.7608, -111.8910], [36.7378, -119.7871], [43.6150, -116.2023], [35.0844, -106.6504], [46.5891, -112.0391]],
    territories: [
      {
        name: "Alaska",
        bounds: { south: 54.5, west: -168.0, north: 71.5, east: -130.0 },
        anchors: [[61.2181, -149.9003], [64.8378, -147.7164], [58.3019, -134.4197], [60.4827, -151.0752]],
      },
      {
        name: "Hawaii",
        bounds: { south: 18.9, west: -160.3, north: 22.3, east: -154.7 },
        anchors: [[21.3069, -157.8583], [20.8783, -156.6825], [19.7297, -155.0900], [21.9811, -159.3711]],
      },
    ],
  },
  {
    code: "ca", name: "Canada", continent: "north-america", weight: 4,
    bounds: { south: 42.0, west: -140.0, north: 70.0, east: -52.6 },
    anchors: [[43.6532, -79.3832], [45.5017, -73.5673], [49.2827, -123.1207], [51.0447, -114.0719], [53.5461, -113.4938], [45.4215, -75.6972], [49.8951, -97.1384], [44.6488, -63.5752], [46.8139, -71.2080], [47.5615, -52.7126], [62.4540, -114.3718], [48.4284, -123.3656]],
  },
  {
    code: "mx", name: "Mexico", continent: "north-america", weight: 3,
    bounds: { south: 14.5, west: -118.4, north: 32.7, east: -86.7 },
    anchors: [[19.4326, -99.1332], [20.6597, -103.3496], [25.6866, -100.3161], [21.1619, -86.8515], [32.5149, -117.0382], [16.8531, -99.8237], [19.1738, -96.1342], [20.9674, -89.5926], [22.1565, -100.9855], [17.0732, -96.7266]],
  },
  {
    code: "gt", name: "Guatemala", continent: "north-america", weight: 0.8,
    bounds: { south: 13.7, west: -92.3, north: 17.8, east: -88.2 },
    anchors: [[14.6349, -90.5069], [14.5586, -90.7339], [15.4700, -88.6300], [16.9167, -89.8833]],
  },
  {
    code: "cr", name: "Costa Rica", continent: "north-america", weight: 0.8,
    bounds: { south: 8.0, west: -85.9, north: 11.2, east: -82.5 },
    anchors: [[9.9281, -84.0907], [10.6267, -85.4377], [9.9763, -83.0417], [8.6266, -83.1836]],
  },
  {
    code: "pa", name: "Panama", continent: "north-america", weight: 0.7,
    bounds: { south: 7.2, west: -83.0, north: 9.6, east: -77.2 },
    anchors: [[8.9824, -79.5199], [8.4333, -82.4333], [9.3547, -79.9000]],
  },
  {
    code: "do", name: "Dominican Republic", continent: "north-america", weight: 0.7,
    bounds: { south: 17.5, west: -72.0, north: 19.9, east: -68.3 },
    anchors: [[18.4861, -69.9312], [19.4517, -70.6970], [18.4273, -68.9728]],
  },
  {
    code: "pr", name: "Puerto Rico", continent: "north-america", weight: 0.6,
    bounds: { south: 17.9, west: -67.3, north: 18.5, east: -65.6 },
    anchors: [[18.4655, -66.1057], [18.2013, -67.1397], [18.0111, -66.6141]],
  },
  {
    code: "jm", name: "Jamaica", continent: "north-america", weight: 0.5,
    bounds: { south: 17.7, west: -78.4, north: 18.5, east: -76.2 },
    anchors: [[17.9714, -76.7931], [18.4762, -77.8939], [18.0179, -76.8099]],
  },
  {
    code: "bm", name: "Bermuda", continent: "north-america", weight: 0.4,
    bounds: { south: 32.2, west: -64.9, north: 32.4, east: -64.6 },
    anchors: [[32.2949, -64.7810], [32.3078, -64.7505]],
  },

  // --------------------------------------------------------- South America --
  {
    code: "br", name: "Brazil", continent: "south-america", weight: 4,
    bounds: { south: -33.8, west: -74.0, north: 5.3, east: -34.8 },
    anchors: [[-23.5505, -46.6333], [-22.9068, -43.1729], [-15.7939, -47.8828], [-12.9777, -38.5016], [-30.0346, -51.2177], [-19.9167, -43.9345], [-8.0476, -34.8770], [-3.7319, -38.5267], [-25.4284, -49.2733], [-3.1190, -60.0217], [-27.5954, -48.5480], [-16.6869, -49.2648]],
  },
  {
    code: "ar", name: "Argentina", continent: "south-america", weight: 2.5,
    bounds: { south: -55.0, west: -73.6, north: -21.8, east: -53.6 },
    anchors: [[-34.6037, -58.3816], [-31.4201, -64.1888], [-32.8908, -68.8272], [-32.9468, -60.6393], [-54.8019, -68.3030], [-38.0055, -57.5426], [-24.7859, -65.4117], [-41.1335, -71.3103]],
  },
  {
    code: "cl", name: "Chile", continent: "south-america", weight: 2,
    bounds: { south: -55.9, west: -75.7, north: -17.5, east: -66.4 },
    anchors: [[-33.4489, -70.6693], [-33.0472, -71.6127], [-36.8201, -73.0444], [-23.6509, -70.3975], [-53.1638, -70.9171], [-39.8142, -73.2459], [-18.4783, -70.3126], [-41.4693, -72.9424]],
  },
  {
    code: "co", name: "Colombia", continent: "south-america", weight: 1.5,
    bounds: { south: -4.2, west: -79.0, north: 12.5, east: -66.9 },
    anchors: [[4.7110, -74.0721], [6.2442, -75.5812], [3.4516, -76.5320], [10.9639, -74.7964], [10.3910, -75.4794], [7.1193, -73.1227]],
  },
  {
    code: "pe", name: "Peru", continent: "south-america", weight: 1.5,
    bounds: { south: -18.4, west: -81.3, north: -0.1, east: -68.7 },
    anchors: [[-12.0464, -77.0428], [-13.5319, -71.9675], [-16.4090, -71.5375], [-8.1116, -79.0288], [-3.7437, -73.2516], [-15.8402, -70.0219]],
  },
  {
    code: "ec", name: "Ecuador", continent: "south-america", weight: 1,
    bounds: { south: -5.0, west: -81.1, north: 1.5, east: -75.2 },
    anchors: [[-0.1807, -78.4678], [-2.1894, -79.8891], [-2.9001, -79.0059], [-1.0546, -80.4525], [-1.6636, -78.6546]],
    territories: [
      {
        name: "Galápagos",
        bounds: { south: -1.5, west: -91.8, north: 0.8, east: -89.2 },
        anchors: [[-0.7440, -90.3126], [-0.9017, -89.6094], [-0.4517, -90.2650]],
      },
    ],
  },
  {
    code: "uy", name: "Uruguay", continent: "south-america", weight: 1,
    bounds: { south: -35.0, west: -58.5, north: -30.1, east: -53.1 },
    anchors: [[-34.9011, -56.1645], [-34.9605, -54.9509], [-31.3833, -57.9667], [-32.3171, -58.0756]],
  },
  {
    code: "bo", name: "Bolivia", continent: "south-america", weight: 1,
    bounds: { south: -22.9, west: -69.6, north: -9.7, east: -57.5 },
    anchors: [[-16.4897, -68.1193], [-17.7833, -63.1821], [-19.0421, -65.2559], [-21.5355, -64.7296]],
  },

  // --------------------------------------------------------------- Oceania --
  {
    code: "au", name: "Australia", continent: "oceania", weight: 4,
    bounds: { south: -43.7, west: 112.9, north: -10.1, east: 153.7 },
    anchors: [[-33.8688, 151.2093], [-37.8136, 144.9631], [-27.4698, 153.0251], [-31.9505, 115.8605], [-34.9285, 138.6007], [-42.8821, 147.3272], [-12.4634, 130.8456], [-35.2809, 149.1300], [-16.9186, 145.7781], [-23.6980, 133.8807], [-19.2590, 146.8169], [-34.4278, 150.8931]],
  },
  {
    code: "nz", name: "New Zealand", continent: "oceania", weight: 2.5,
    bounds: { south: -47.3, west: 166.4, north: -34.4, east: 178.6 },
    anchors: [[-36.8485, 174.7633], [-41.2865, 174.7762], [-43.5321, 172.6362], [-45.8788, 170.5028], [-45.0312, 168.6626], [-39.0556, 174.0752], [-38.1368, 176.2497], [-42.4167, 171.2000]],
  },
  {
    code: "gu", name: "Guam", continent: "oceania", weight: 0.4,
    bounds: { south: 13.2, west: 144.6, north: 13.7, east: 145.0 },
    anchors: [[13.4443, 144.7937], [13.4757, 144.7489]],
  },
];

/** Index for constant time lookup by ISO code. */
const BY_CODE = new Map(COUNTRIES.map((country) => [country.code, country]));

export function findCountry(code: string): Country | undefined {
  return BY_CODE.get(code.toLowerCase());
}

export function countryName(code: string): string {
  return findCountry(code)?.name ?? code.toUpperCase();
}

export function countriesIn(continent: Continent): readonly Country[] {
  return COUNTRIES.filter((country) => country.continent === continent);
}

/** Alphabetical list for the country picker in streak mode. */
export const COUNTRY_OPTIONS: readonly { code: string; name: string }[] = [...COUNTRIES]
  .map((country) => ({ code: country.code, name: country.name }))
  .sort((a, b) => a.name.localeCompare(b.name));

export const CONTINENT_NAMES: Record<Continent, string> = {
  africa: "Africa",
  asia: "Asia",
  europe: "Europe",
  "north-america": "North America",
  "south-america": "South America",
  oceania: "Oceania",
};
