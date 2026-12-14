// Places people can pick as "my area". Coordinates are approximate centres; radiusKm is
// how far around that centre counts as "in the area". Reports without GPS are matched by
// name instead (see lib/area.js → inArea).

// Neighbourhoods offered when the state is Lagos.
export const LAGOS_AREAS = [
  { name: "Agege", lat: 6.615, lng: 3.3208 },
  { name: "Ajah", lat: 6.4667, lng: 3.5667 },
  { name: "Alimosho / Egbeda", lat: 6.5917, lng: 3.2917, keys: ["Alimosho", "Egbeda", "Ikotun", "Idimu"] },
  { name: "Apapa", lat: 6.4489, lng: 3.359 },
  { name: "Badagry", lat: 6.415, lng: 2.8813, radiusKm: 12 },
  { name: "Epe", lat: 6.5841, lng: 3.9834, radiusKm: 12 },
  { name: "Festac / Amuwo-Odofin", lat: 6.4667, lng: 3.2833, keys: ["Festac", "Amuwo"] },
  { name: "Gbagada", lat: 6.555, lng: 3.389 },
  { name: "Ikeja", lat: 6.6018, lng: 3.3515, keys: ["Ikeja", "Allen", "Opebi", "Alausa", "Oregun"] },
  { name: "Ikorodu", lat: 6.6194, lng: 3.5105, radiusKm: 10 },
  { name: "Ikoyi", lat: 6.45, lng: 3.4333 },
  { name: "Lagos Island", lat: 6.4541, lng: 3.3947, keys: ["Lagos Island", "Balogun", "Idumota", "Marina", "Obalende"] },
  { name: "Lekki", lat: 6.45, lng: 3.5, radiusKm: 10, keys: ["Lekki", "Admiralty", "Chevron", "Ikate", "Jakande"] },
  { name: "Maryland / Ojota", lat: 6.5711, lng: 3.3676, keys: ["Maryland", "Ojota", "Ketu", "Mile 12"] },
  { name: "Mushin", lat: 6.5273, lng: 3.3414 },
  { name: "Oshodi / Isolo", lat: 6.555, lng: 3.3433, keys: ["Oshodi", "Isolo", "Ajao"] },
  { name: "Surulere", lat: 6.5, lng: 3.35 },
  { name: "Victoria Island", lat: 6.4281, lng: 3.4219, keys: ["Victoria Island", "V.I", "Oniru"] },
  { name: "Yaba", lat: 6.5095, lng: 3.3711, keys: ["Yaba", "Akoka", "Ebute Metta", "Sabo"] },
];

// The 36 states and the FCT, centred on the capital.
export const STATES = [
  { name: "Abia", capital: "Umuahia", lat: 5.5263, lng: 7.4896 },
  { name: "Abuja (FCT)", capital: "Abuja", lat: 9.0765, lng: 7.3986, keys: ["Abuja", "FCT", "Federal Capital Territory"] },
  { name: "Adamawa", capital: "Yola", lat: 9.2035, lng: 12.4954 },
  { name: "Akwa Ibom", capital: "Uyo", lat: 5.0377, lng: 7.9128 },
  { name: "Anambra", capital: "Awka", lat: 6.212, lng: 7.074, keys: ["Anambra", "Awka", "Onitsha", "Nnewi"] },
  { name: "Bauchi", capital: "Bauchi", lat: 10.3158, lng: 9.8442 },
  { name: "Bayelsa", capital: "Yenagoa", lat: 4.9267, lng: 6.2676 },
  { name: "Benue", capital: "Makurdi", lat: 7.7322, lng: 8.5391 },
  { name: "Borno", capital: "Maiduguri", lat: 11.8333, lng: 13.15 },
  { name: "Cross River", capital: "Calabar", lat: 4.9757, lng: 8.3417 },
  { name: "Delta", capital: "Asaba", lat: 6.2059, lng: 6.6959, keys: ["Delta State", "Asaba", "Warri", "Sapele"] },
  { name: "Ebonyi", capital: "Abakaliki", lat: 6.3249, lng: 8.1137 },
  { name: "Edo", capital: "Benin City", lat: 6.335, lng: 5.6037, keys: ["Edo State", "Benin City", "Auchi", "Ekpoma"] },
  { name: "Ekiti", capital: "Ado-Ekiti", lat: 7.621, lng: 5.2215 },
  { name: "Enugu", capital: "Enugu", lat: 6.4584, lng: 7.5464, keys: ["Enugu", "Nsukka"] },
  { name: "Gombe", capital: "Gombe", lat: 10.2897, lng: 11.1673 },
  { name: "Imo", capital: "Owerri", lat: 5.485, lng: 7.035, keys: ["Imo State", "Owerri", "Orlu", "Okigwe"] },
  { name: "Jigawa", capital: "Dutse", lat: 11.7562, lng: 9.3388 },
  { name: "Kaduna", capital: "Kaduna", lat: 10.5105, lng: 7.4165, keys: ["Kaduna", "Zaria"] },
  { name: "Kano", capital: "Kano", lat: 12.0022, lng: 8.592 },
  { name: "Katsina", capital: "Katsina", lat: 12.9908, lng: 7.6018 },
  { name: "Kebbi", capital: "Birnin Kebbi", lat: 12.4539, lng: 4.1975 },
  { name: "Kogi", capital: "Lokoja", lat: 7.8023, lng: 6.7333 },
  { name: "Kwara", capital: "Ilorin", lat: 8.4966, lng: 4.5421 },
  { name: "Lagos", capital: "Ikeja", lat: 6.5244, lng: 3.3792, radiusKm: 45, keys: ["Lagos"] },
  { name: "Nasarawa", capital: "Lafia", lat: 8.4939, lng: 8.515 },
  { name: "Niger", capital: "Minna", lat: 9.6139, lng: 6.5569, keys: ["Niger State", "Minna", "Bida", "Suleja"] },
  { name: "Ogun", capital: "Abeokuta", lat: 7.1475, lng: 3.3619, keys: ["Ogun", "Abeokuta", "Sagamu", "Ijebu", "Ota"] },
  { name: "Ondo", capital: "Akure", lat: 7.2526, lng: 5.1931, keys: ["Ondo", "Akure"] },
  { name: "Osun", capital: "Osogbo", lat: 7.7827, lng: 4.5418, keys: ["Osun", "Osogbo", "Ile-Ife", "Ilesa"] },
  { name: "Oyo", capital: "Ibadan", lat: 7.3775, lng: 3.947, keys: ["Oyo", "Ibadan", "Ogbomoso"] },
  { name: "Plateau", capital: "Jos", lat: 9.8965, lng: 8.8583, keys: ["Plateau", "Jos"] },
  { name: "Rivers", capital: "Port Harcourt", lat: 4.8156, lng: 7.0498, keys: ["Rivers State", "Port Harcourt", "Obio", "Eleme", "Bonny"] },
  { name: "Sokoto", capital: "Sokoto", lat: 13.0059, lng: 5.2476 },
  { name: "Taraba", capital: "Jalingo", lat: 8.8937, lng: 11.36 },
  { name: "Yobe", capital: "Damaturu", lat: 11.747, lng: 11.9608 },
  { name: "Zamfara", capital: "Gusau", lat: 12.1704, lng: 6.6641 },
];

export const DEFAULT_STATE_RADIUS_KM = 80;
export const DEFAULT_AREA_RADIUS_KM = 5;
