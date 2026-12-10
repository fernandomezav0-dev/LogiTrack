export const DEPOT = {
  name: 'Almacén Central MYPE SJL',
  address: 'Av. Próceres de la Independencia 1840, San Juan de Lurigancho',
  lat: -12.0086,
  lng: -77.0057,
  zone: 'SJL'
};

export const ZONE_VIEWS = {
  'Toda Lima': { center: [-12.058, -77.015], zoom: 12 },
  'SJL': { center: [-11.995, -77.001], zoom: 13 },
  'Lima Moderna': { center: [-12.105, -77.028], zoom: 13 }
};

export const DRIVER_SPECS = [
  {
    id: 1,
    name: 'Luis Mendoza',
    phone: '987 410 201',
    plate: 'ABC-123',
    vehicleType: 'Van',
    zone: 'Lima Moderna',
    corridor: [
      [-12.0086, -77.0057],
      [-12.0365, -77.0168],
      [-12.0845, -77.0338],
      [-12.0942, -77.0321],
      [-12.1188, -77.0315]
    ],
    altCorridor: [
      [-12.0086, -77.0057],
      [-12.0490, -77.0040],
      [-12.0885, -77.0195],
      [-12.1050, -77.0245],
      [-12.1188, -77.0315]
    ]
  },
  {
    id: 2,
    name: 'Ana Flores',
    phone: '987 410 202',
    plate: 'BDX-248',
    vehicleType: 'Van',
    zone: 'SJL',
    corridor: [
      [-12.0086, -77.0057],
      [-12.0162, -77.0021],
      [-12.0225, -76.9964],
      [-12.0110, -76.9882],
      [-11.9985, -76.9942]
    ],
    altCorridor: [
      [-12.0086, -77.0057],
      [-12.0020, -76.9990],
      [-12.0068, -76.9860],
      [-12.0110, -76.9882],
      [-11.9985, -76.9942]
    ]
  },
  {
    id: 3,
    name: 'Carlos Ruiz',
    phone: '987 410 203',
    plate: 'CFR-356',
    vehicleType: 'Van',
    zone: 'Lima Moderna',
    corridor: [
      [-12.0935, -77.0235],
      [-12.1048, -77.0218],
      [-12.1128, -77.0185],
      [-12.1165, -77.0072],
      [-12.1210, -76.9985]
    ],
    altCorridor: [
      [-12.0935, -77.0235],
      [-12.0982, -77.0110],
      [-12.1060, -77.0012],
      [-12.1140, -76.9988],
      [-12.1210, -76.9985]
    ]
  },
  {
    id: 4,
    name: 'Rosa Salazar',
    phone: '987 410 204',
    plate: 'DKL-472',
    vehicleType: 'Furgón',
    zone: 'SJL',
    corridor: [
      [-12.0086, -77.0057],
      [-11.9980, -77.0075],
      [-11.9882, -77.0052],
      [-11.9795, -77.0018],
      [-11.9718, -76.9965]
    ],
    altCorridor: [
      [-12.0086, -77.0057],
      [-11.9975, -77.0145],
      [-11.9845, -77.0120],
      [-11.9765, -77.0040],
      [-11.9718, -76.9965]
    ]
  },
  {
    id: 5,
    name: 'Miguel Castro',
    phone: '987 410 205',
    plate: 'EMN-589',
    vehicleType: 'Van',
    zone: 'SJL',
    corridor: [
      [-12.0086, -77.0057],
      [-11.9922, -76.9985],
      [-11.9815, -76.9935],
      [-11.9690, -76.9905],
      [-11.9625, -76.9862]
    ],
    altCorridor: [
      [-12.0086, -77.0057],
      [-11.9950, -77.0088],
      [-11.9785, -77.0020],
      [-11.9675, -76.9930],
      [-11.9625, -76.9862]
    ]
  }
];

export const LIMA_LOCATIONS = [
  { address: 'Av. Pardo 420, Miraflores', zone: 'Lima Moderna', lat: -12.1190, lng: -77.0320, verified: true },
  { address: 'Calle Las Flores 180, San Isidro', zone: 'Lima Moderna', lat: -12.0942, lng: -77.0321, verified: true },
  { address: 'Av. Angamos 650, Surquillo', zone: 'Lima Moderna', lat: -12.1128, lng: -77.0185, verified: true },
  { address: 'Av. Arequipa 1820, Lince', zone: 'Lima Moderna', lat: -12.0845, lng: -77.0338, verified: true },
  { address: 'Mz. K Lt. 14 AA.HH. Bayóvar, SJL', zone: 'SJL', lat: -11.9625, lng: -76.9862, verified: false, informalHint: 'Pasaje peatonal detrás de loza deportiva Bayóvar' },
  { address: 'Av. Las Flores de Primavera 456, SJL', zone: 'SJL', lat: -11.9985, lng: -77.0095, verified: true },
  { address: 'Av. Canto Grande 2310, SJL', zone: 'SJL', lat: -11.9795, lng: -76.9935, verified: true },
  { address: 'Jr. Las Alondras 312, Zárate, SJL', zone: 'SJL', lat: -12.0225, lng: -76.9964, verified: true },
  { address: 'Urb. Mangomarca Mz. D Lt. 8, SJL', zone: 'SJL', lat: -12.0110, lng: -76.9845, verified: true },
  { address: 'Av. Fernando Wiesse 3410, SJL', zone: 'SJL', lat: -11.9718, lng: -76.9965, verified: true },
  { address: 'Psje. Los Eucaliptos s/n, Canto Rey, SJL', zone: 'SJL', lat: -11.9882, lng: -77.0012, verified: false, informalHint: 'Ingreso frente a botica Santa Rosa, portón verde' },
  { address: 'Av. Santa Rosa 980, SJL', zone: 'SJL', lat: -11.9922, lng: -76.9985, verified: true },
  { address: 'Calle Berlín 210, Miraflores', zone: 'Lima Moderna', lat: -12.1215, lng: -77.0342, verified: true },
  { address: 'Av. Javier Prado Este 1140, San Isidro', zone: 'Lima Moderna', lat: -12.0912, lng: -77.0190, verified: true }
];
