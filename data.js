// Robot list from the USTARX public products page (https://www.ustarx.ai/products (public pages, collected 2026-11-18))
export const ROBOTS = [
 {
  "id": "agibot-d1-maxpro",
  "name": "AGIBOT D1 MaxPro",
  "category": "Quadruped (heavy payload)",
  "summary": "Heavy-payload quadruped for industrial inspection (meter reading, defect detection, abnormal temperature), emergency response (gas and life detection) and heavy logistics. IP67, autonomous return-to-charge.",
  "buy_usd": 62999,
  "lease_usd_month": 5250,
  "url": "https://www.ustarx.ai/products/agibot-d1-maxpro",
  "specs": {
   "Weight": "64 kg",
   "Rated payload": "50 kg",
   "Runtime": "5.5 h (2.5 h at full payload)",
   "Stairs": "30 cm continuous",
   "Max speed": "3 m/s",
   "Max climb angle": "45 degrees",
   "Protection": "IP67",
   "Operating temp": "-20 to 55 C"
  },
  "use_cases": [
   "industrial inspection",
   "inspection",
   "emergency response",
   "gas detection",
   "heavy payload",
   "outdoor",
   "plant",
   "utility",
   "oil and gas"
  ],
  "model": {
   "type": "quadruped",
   "body": 3883337,
   "dark": 1711136,
   "accent": 13215850,
   "scale": 1.5,
   "handle": true,
   "kit": true
  }
 },
 {
  "id": "agibot-d1-max",
  "name": "AGIBOT D1 Max",
  "category": "Quadruped (wheel-leg)",
  "summary": "Lightweight wheel-leg quadruped with near 1:1 payload-to-weight ratio for security patrol, cable temperature and damage inspection, and research. Vision, LiDAR, ultrasonic and IMU sensors; IP67; autonomous return-to-charge.",
  "buy_usd": 39999,
  "lease_usd_month": 3333,
  "url": "https://www.ustarx.ai/products/agibot-d1-max",
  "specs": {
   "Weight": "40 kg",
   "Rated payload": "30 kg",
   "Runtime at payload": "3.5 h",
   "Stairs": "22 cm continuous",
   "Max speed": "8 m/s",
   "Max climb angle": "45 degrees",
   "Protection": "IP67"
  },
  "use_cases": [
   "security patrol",
   "security",
   "patrol",
   "inspection",
   "cable inspection",
   "research",
   "outdoor",
   "campus"
  ],
  "model": {
   "type": "quadruped",
   "body": 14672872,
   "accent": 2067455,
   "wheels": true,
   "scale": 1.15
  }
 },
 {
  "id": "agibot-d1-ultra",
  "name": "AGIBOT D1 Ultra",
  "category": "Quadruped (compact)",
  "summary": "Compact, agile all-terrain quadruped (reinforcement-learning locomotion) for light security patrol, industrial inspection, research and education, with expansion interfaces for secondary development.",
  "buy_usd": 8599,
  "lease_usd_month": 717,
  "url": "https://www.ustarx.ai/products/agibot-d1-ultra",
  "specs": {
   "Weight": "15 kg",
   "Rated payload": "5 kg",
   "Runtime at payload": "1 h",
   "Stairs": "16 cm",
   "Max running speed": "3.7 m/s",
   "Protection": "IP54"
  },
  "use_cases": [
   "security patrol",
   "inspection",
   "research",
   "education",
   "entertainment",
   "low budget"
  ],
  "model": {
   "type": "quadruped",
   "body": 15330543,
   "accent": 2067455
  }
 },
 {
  "id": "agibot-d1-edu",
  "name": "AGIBOT D1 Edu",
  "category": "Quadruped (education)",
  "summary": "Compact agile quadruped for educational research, performances and interactive entertainment, supporting secondary development and customization.",
  "buy_usd": 7199,
  "lease_usd_month": 600,
  "url": "https://www.ustarx.ai/products/agibot-d1-edu",
  "specs": {
   "Weight": "15 kg",
   "Rated payload": "5 kg",
   "Battery life": "1-2 h",
   "Stairs": "16 cm",
   "Max running speed": "3.7 m/s",
   "Vertical jump": "35 cm"
  },
  "use_cases": [
   "education",
   "university",
   "research",
   "student",
   "entertainment",
   "performance",
   "rental"
  ],
  "model": {
   "type": "quadruped",
   "body": 15987696,
   "accent": 2067455
  }
 },
 {
  "id": "agibot-d1-edu-pro",
  "name": "AGIBOT D1 Edu Pro",
  "category": "Quadruped (ROS/ROS2 education kit)",
  "summary": "D1 Edu quadruped plus an education top-mount kit purpose-built for ROS/ROS2 courses and labs: Qualcomm QCS8550 compute (Ubuntu 22.04), Orbbec 3D camera, 360 degree LiDAR, far-field voice module and touch display. For SLAM, object recognition and robotics curriculum.",
  "buy_usd": 10999,
  "lease_usd_month": 917,
  "url": "https://www.ustarx.ai/products/agibot-d1-edu-pro",
  "specs": {
   "Compute": "Qualcomm QCS8550, Ubuntu 22.04, 16GB + 128GB",
   "LiDAR": "360 degree, 40 m range, 148,000 pts/s",
   "3D camera": "Orbbec active-stereo, 0.2-2.5 m",
   "Voice": "4-mic far-field array",
   "Display": "4.3 inch touch",
   "Battery life": "1-2 h",
   "Max running speed": "3.7 m/s"
  },
  "use_cases": [
   "ros",
   "ros2",
   "robotics course",
   "curriculum",
   "lab",
   "university",
   "college",
   "school",
   "education",
   "research",
   "slam",
   "teaching"
  ],
  "model": {
   "type": "quadruped",
   "body": 15987696,
   "accent": 2067455,
   "kit": true
  }
 },
 {
  "id": "agibot-d1-pro",
  "name": "AGIBOT D1 Pro",
  "category": "Quadruped (entry level)",
  "summary": "Entry-level compact quadruped for group performances, paid rentals, interactive entertainment and basic educational research.",
  "buy_usd": 3699,
  "lease_usd_month": 308,
  "url": "https://www.ustarx.ai/products/agibot-d1-pro",
  "specs": {
   "Weight": "15 kg",
   "Rated payload": "5 kg",
   "Battery life": "1-2 h",
   "Stairs": "16 cm",
   "Max running speed": "3.7 m/s",
   "Vertical jump": "35 cm"
  },
  "use_cases": [
   "entertainment",
   "performance",
   "rental",
   "kids",
   "education",
   "low budget",
   "cheapest"
  ],
  "model": {
   "type": "quadruped",
   "body": 3027512,
   "dark": 1382171,
   "accent": 2067455
  }
 },
 {
  "id": "agibot-a2-ultra",
  "name": "AGIBOT A2 Ultra",
  "category": "Full-size humanoid",
  "summary": "Full-size humanoid deployed commercially at scale (CR, CE-MD, CE-RED, FCC certified). Professional guide and receptionist: proactive greeting, VIP service, guided tours, free-form Q&A on enterprise knowledge bases, multilingual. Also entertainment performances and brand ambassador.",
  "buy_usd": 59999,
  "lease_usd_month": 5000,
  "url": "https://www.ustarx.ai/products/agibot-a2-ultra",
  "specs": {
   "Height": "169 cm",
   "Weight": "69 kg",
   "Total DoF": "40",
   "Walking speed": "0.8 m/s",
   "Battery life": "3 h",
   "Sensors": "LiDAR + fisheye + RGBD + RGB cameras",
   "Compute": "NVIDIA Jetson Orin"
  },
  "use_cases": [
   "reception",
   "receptionist",
   "guided tours",
   "front desk",
   "lobby",
   "vip guests",
   "brand ambassador",
   "entertainment",
   "performance",
   "exhibition",
   "hotel",
   "showroom"
  ],
  "model": {
   "type": "humanoid",
   "scale": 1,
   "body": 10988718,
   "accent": 2067455
  }
 },
 {
  "id": "agibot-a2-lite",
  "name": "AGIBOT A2 Lite",
  "category": "Full-size humanoid",
  "summary": "Cost-effective full-size humanoid for entertainment and commercial performance. Multi-robot fleet control, drag-and-drop choreography, dozens of performance types (Tai Chi, drumming, dancing). Brand ambassador for promotions and events.",
  "buy_usd": null,
  "lease_usd_month": null,
  "url": "https://www.ustarx.ai/products/agibot-a2-lite",
  "specs": {
   "Height": "169 cm",
   "Weight": "63 kg",
   "Total DoF": "23",
   "Walking speed": "0.8 m/s",
   "Battery life": "4.5 h",
   "Fleet control": "Yes"
  },
  "use_cases": [
   "entertainment",
   "performance",
   "dance",
   "show",
   "events",
   "brand ambassador",
   "promotion",
   "marketing",
   "fleet"
  ],
  "model": {
   "type": "humanoid",
   "scale": 1,
   "body": 12896721,
   "accent": 2067455
  }
 },
 {
  "id": "agibot-x2",
  "name": "AGIBOT X2",
  "category": "Half-size humanoid",
  "summary": "Half-size humanoid for entertainment and commercial performance. Customizable persona and voice, facial/gesture/pose recognition, 30+ animated expressions, touch response, 20+ preset motions. Lightweight with a flexible shell for safety.",
  "buy_usd": 26399,
  "lease_usd_month": 2200,
  "url": "https://www.ustarx.ai/products/agibot-x2",
  "specs": {
   "Height": "131 cm",
   "Weight": "35 kg",
   "Total DoF": "25",
   "Max payload": "3 kg",
   "Max walking speed": "2 m/s",
   "Battery": "500 Wh",
   "Battery life": "2 h"
  },
  "use_cases": [
   "receptionist",
   "in-store",
   "retail",
   "tourism",
   "brand ambassador",
   "entertainment",
   "interaction",
   "kids",
   "school"
  ],
  "model": {
   "type": "humanoid",
   "scale": 0.74,
   "body": 15856372,
   "accent": 2067455
  }
 },
 {
  "id": "agibot-x2-ultra",
  "name": "AGIBOT X2 Ultra",
  "category": "Half-size humanoid",
  "summary": "Half-size humanoid for exhibition guide, in-store receptionist, tourism ambassador or research and education advocate. Autonomous narration and knowledge-base Q&A, facial recognition greetings, LiDAR mapping with obstacle avoidance, optional dexterous hands and VR teleoperation.",
  "buy_usd": 42999,
  "lease_usd_month": 3583,
  "url": "https://www.ustarx.ai/products/agibot-x2-ultra",
  "specs": {
   "Height": "131 cm",
   "Weight": "39 kg",
   "Total DoF": "30",
   "Max payload": "3 kg",
   "Max walking speed": "2 m/s",
   "Battery life": "2 h",
   "Compute": "NVIDIA Orin NX 16GB",
   "Secondary development": "Yes"
  },
  "use_cases": [
   "exhibition guide",
   "museum",
   "tour guide",
   "receptionist",
   "in-store",
   "retail",
   "front desk",
   "education",
   "research",
   "brand ambassador",
   "hospital lobby",
   "school"
  ],
  "model": {
   "type": "humanoid",
   "scale": 0.74,
   "body": 15856372,
   "accent": 13215850
  }
 },
 {
  "id": "agibot-a2-w",
  "name": "AGIBOT A2-W",
  "category": "Wheeled dual-arm robot",
  "summary": "Wheeled general-purpose dual-arm robot for flexible manufacturing: tote depalletizing/palletizing, loading/unloading, inter-workstation material transfer. Hot-swappable battery for 24-hour operation, open APIs and SDK.",
  "buy_usd": null,
  "lease_usd_month": null,
  "url": "https://www.ustarx.ai/products/agibot-a2-w",
  "specs": {
   "Weight": "230 kg",
   "Total DoF": "22",
   "Max dual-arm payload": "15 kg",
   "Working height": "0-2 m",
   "Top speed": "1 m/s",
   "Battery life": "5 h, hot-swappable",
   "Compute": "275 TOPS",
   "Perception": "360 degree LiDAR + visual-force"
  },
  "use_cases": [
   "manufacturing",
   "factory",
   "warehouse",
   "logistics",
   "palletizing",
   "depalletizing",
   "tote handling",
   "material transfer",
   "loading",
   "assembly",
   "picking"
  ],
  "model": {
   "type": "wheeled",
   "body": 15659251,
   "accent": 2067455
  }
 },
 {
  "id": "agibot-g2",
  "name": "AGIBOT G2",
  "category": "Industrial-grade humanoid",
  "summary": "Industrial-grade general-purpose humanoid with high-precision force-controlled dual arms (sub-millimeter), multi-person voice interaction and knowledge-base Q&A, omnidirectional movement, hot-swappable dual batteries and auto recharging. Rich SDK for custom development.",
  "buy_usd": 143999,
  "lease_usd_month": 12000,
  "url": "https://www.ustarx.ai/products/agibot-g2",
  "specs": {
   "Height": "122.5-179.5 cm",
   "Weight": "185 kg",
   "DoF (excl. end effector)": "26",
   "Edge compute": "2070 TFLOPS",
   "Battery life": "4 h+",
   "Single arm span": "69.5 cm"
  },
  "use_cases": [
   "logistics",
   "sorting",
   "security inspection",
   "patrol",
   "research",
   "education",
   "university",
   "manipulation",
   "industrial",
   "lab"
  ],
  "model": {
   "type": "wheeled",
   "body": 14672872,
   "dark": 2303790,
   "accent": 2067455
  }
 },
 {
  "id": "bellabot-pro",
  "name": "BellaBot Pro",
  "category": "Delivery robot",
  "summary": "Full-stack food delivery robot for North American restaurants. Multi-tray serving, customer-facing touch display for order updates. Local deployment with on-site SLAM mapping, commissioning, staff training and after-sales support included.",
  "buy_usd": 9900,
  "lease_usd_month": 825,
  "url": "https://www.ustarx.ai/products/bellabot-pro",
  "specs": {
   "Payload": "40 kg (10 kg per tray)",
   "Trays": "4 trays",
   "Runtime": "up to 11 h",
   "Charging": "4.5 h",
   "Cruise speed": "0.2-1.2 m/s",
   "Navigation": "VSLAM + LiDAR SLAM",
   "Path clearance": "65 cm",
   "Modes": "Delivery / Cruise / Recycle / Birthday / Guide"
  },
  "use_cases": [
   "food delivery",
   "restaurant",
   "hotel",
   "cafe",
   "bar",
   "cafeteria",
   "food court",
   "table service",
   "dish return"
  ],
  "model": {
   "type": "delivery",
   "body": 16250869,
   "accent": 2067455
  }
 },
 {
  "id": "agibot-c5",
  "name": "AGIBOT C5",
  "category": "Cleaning robot",
  "summary": "Intelligent cleaning robot for mid-to-large indoor spaces: sweeping, scrubbing and dry mopping in one unit. LiDAR + visual navigation, automated station (auto charging, refill and drain, self-cleaning dirty water tank), works with access control and elevators for unattended operation.",
  "buy_usd": 19699,
  "lease_usd_month": 1642,
  "url": "https://www.ustarx.ai/products/agibot-c5",
  "specs": {
   "Max cleaning efficiency": "1980 m2/h",
   "Scrubbing width": "550 mm",
   "Scrubbing runtime": "3 h",
   "Water tank": "90 L",
   "Debris pickup rate": "95%",
   "Noise": "<68 dB(A)",
   "Weight": "170 kg"
  },
  "use_cases": [
   "cleaning",
   "floor cleaning",
   "janitorial",
   "supermarket",
   "office building",
   "airport",
   "transportation hub",
   "factory",
   "mall",
   "hospital",
   "facility management"
  ],
  "model": {
   "type": "cleaner",
   "body": 15527664,
   "accent": 2067455
  }
 }
];

// Real-world STANDING size in metres (L along the robot's facing axis x W x H), from the
// makers' own spec sheets and distributor listings. Used to place every robot at true size:
//   quadrupeds give l,w,h and are fitted per axis (real robot dogs are low and long);
//   the rest give h and are scaled uniformly to that height.
// Sources: AGIBOT store / Generation Robots / RobotShop datasheets (D1 family, A2/X2/G2),
//   Pudu (BellaBot Pro 570x550x1290 mm). Values marked ~ are estimated between known models.
export const REAL = {
 "agibot-d1-maxpro":   { l: 1.23,  w: 0.53, h: 0.87, label: '1.23 m long · 0.53 m wide · 0.73 m tall' },   // 1230 x 530 x 730 mm body; 0.87 m to the antenna tips (measured on the side photo)
 "agibot-d1-max":      { h: 0.68 },                       // wheel-leg MaxPro body, ~1.0 m long (estimate); fit by height so the wheels keep their shape
 "agibot-d1-ultra":   { l: 0.63,  w: 0.36, h: 0.42 },   // 630 x 360 x 420 mm
 "agibot-d1-edu":     { l: 0.635, w: 0.36, h: 0.42 },   // 635 x 360 x 420 mm
 "agibot-d1-edu-pro": { l: 0.635, w: 0.36, h: 0.58 },   // Edu body + top lidar/kit tower
 "agibot-d1-pro":     { l: 0.635, w: 0.36, h: 0.42 },   // 635 x 360 x 420 mm
 "agibot-a2-ultra":   { h: 1.69 },                       // 169 cm
 "agibot-a2-lite":    { h: 1.69 },                       // 169 cm
 "agibot-x2":         { h: 1.31 },                       // 131 cm
 "agibot-x2-ultra":   { h: 1.31 },                       // 131 cm
 "agibot-a2-w":       { h: 1.63 },                       // 770 x 620 x 1630 mm (AGIBOT spec, sold now as G1 MAX); fit by height, arms reach past the base
 "agibot-g2":         { h: 1.75 },                       // adjustable 122.5-179.5 cm, stand tall
 "bellabot-pro":       { l: 0.57, w: 0.55, h: 1.29 },     // 570 x 550 x 1290 mm (Pudu spec, BellaBot Pro)
 "agibot-c5":          { h: 1.10 },                       // 1.10 m to the e-stop; body ~0.60 x 0.62 m measured (0.78 m includes the side brushes); fit by height
};
