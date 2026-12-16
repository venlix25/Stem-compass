"use strict";

const ORDER = ["Math", "Physics", "Chemistry"];

const SUBJECTS = {
  Math: {
    symbol: "\u2211",
    logoClass: "logo-math",
    accent: "#4f46e5",
    tagline: "Algebra, functions, and the calculus on-ramp.",
    questions: [
      {
        prompt: "In a right triangle, <strong>sin \u03b8 = 3/5</strong> and \u03b8 is acute. What is <strong>cos \u03b8</strong>?",
        choices: ["4/5", "3/4", "5/4", "1/5"],
        correct: 0,
        explain: "It is a 3\u20134\u20135 triangle: opposite = 3, hypotenuse = 5, so adjacent = 4. Therefore cos \u03b8 = adjacent / hypotenuse = 4/5.",
        ka: { label: "Right triangles & trigonometry", url: "https://www.khanacademy.org/math/trigonometry" }
      },
      {
        prompt: "What is the derivative of <strong>f(x) = 3x\u00b2 + 2x</strong> with respect to x?",
        choices: ["3x + 2", "6x + 2", "6x\u00b2 + 2", "x\u00b3 + x\u00b2"],
        correct: 1,
        explain: "Use the power rule: d/dx(3x\u00b2) = 6x and d/dx(2x) = 2. The derivative is 6x + 2.",
        ka: { label: "Derivatives", url: "https://www.khanacademy.org/math/ap-calculus-ab" }
      },
      {
        prompt: "A ball&rsquo;s height in metres is <strong>h(t) = \u22125t\u00b2 + 20t</strong>. When does it hit the ground?",
        choices: ["1 s", "2 s", "4 s", "5 s"],
        correct: 2,
        explain: "Set h(t) = 0: \u22125t(t \u2212 4) = 0. The ball starts at t = 0 and lands at t = 4 s.",
        ka: { label: "Quadratic equations", url: "https://www.khanacademy.org/math/algebra" }
      },
      {
        prompt: "If <strong>2<sup>x+1</sup> = 32</strong>, what is <strong>x</strong>?",
        choices: ["3", "4", "5", "6"],
        correct: 1,
        explain: "Rewrite 32 as 2\u2075. Then x + 1 = 5, so x = 4.",
        ka: { label: "Exponents & logarithms", url: "https://www.khanacademy.org/math/algebra2" }
      },
      {
        prompt: "The graph of <strong>y = f(x)</strong> is shifted <strong>3 units right</strong> and <strong>2 units up</strong>. Which equation matches the new graph?",
        choices: ["y = f(x \u2212 3) + 2", "y = f(x + 3) + 2", "y = f(x \u2212 2) + 3", "y = f(x + 2) \u2212 3"],
        correct: 0,
        explain: "A right shift replaces x with (x \u2212 3). An upward shift adds 2 outside the function, giving y = f(x \u2212 3) + 2.",
        ka: { label: "Function transformations", url: "https://www.khanacademy.org/math/precalculus" }
      },
      {
        prompt: "Solve the system: <strong>2x + y = 11</strong> and <strong>x \u2212 y = 1</strong>. What is <strong>x</strong>?",
        choices: ["2", "3", "4", "5"],
        correct: 2,
        explain: "Add the equations: (2x + y) + (x \u2212 y) = 11 + 1, so 3x = 12 and x = 4.",
        ka: { label: "Systems of equations", url: "https://www.khanacademy.org/math/algebra" }
      },
      {
        prompt: "A circle has a radius of <strong>5 cm</strong>. What is its area?",
        choices: ["10\u03c0 cm\u00b2", "25\u03c0 cm\u00b2", "50\u03c0 cm\u00b2", "5\u03c0 cm\u00b2"],
        correct: 1,
        explain: "Area = \u03c0r\u00b2 = \u03c0(5)\u00b2 = 25\u03c0 cm\u00b2.",
        ka: { label: "Circles", url: "https://www.khanacademy.org/math/geometry" }
      },
      {
        prompt: "The sequence <strong>3, 7, 11, ...</strong> is arithmetic. What is the <strong>10th term</strong>?",
        choices: ["35", "39", "40", "43"],
        correct: 1,
        explain: "The common difference is 4. The nth term is 3 + (n \u2212 1)(4). For n = 10: 3 + 9(4) = 39.",
        ka: { label: "Sequences", url: "https://www.khanacademy.org/math/algebra" }
      },
      {
        prompt: "A bag has <strong>4 red</strong> and <strong>6 blue</strong> marbles. What is the probability of drawing a red marble?",
        choices: ["2/5", "3/5", "2/3", "4/6"],
        correct: 0,
        explain: "There are 10 marbles in total and 4 are red. P(red) = 4/10 = 2/5.",
        ka: { label: "Probability", url: "https://www.khanacademy.org/math/statistics-probability" }
      },
      {
        prompt: "A population of <strong>100</strong> doubles every <strong>3 hours</strong>. What is the population after <strong>9 hours</strong>?",
        choices: ["300", "600", "800", "900"],
        correct: 2,
        explain: "Nine hours is three doubling periods: 100 \u2192 200 \u2192 400 \u2192 800.",
        ka: { label: "Exponential growth", url: "https://www.khanacademy.org/math/algebra2" }
      },
      {
        prompt: "What is the average rate of change of <strong>f(x) = x\u00b2</strong> from <strong>x = 1</strong> to <strong>x = 3</strong>?",
        choices: ["2", "4", "6", "8"],
        correct: 1,
        explain: "Average rate of change = [f(3) \u2212 f(1)] / (3 \u2212 1) = (9 \u2212 1) / 2 = 4.",
        ka: { label: "Average rate of change", url: "https://www.khanacademy.org/math/precalculus" }
      },
      {
        prompt: "On the unit circle, what is <strong>sin(\u03c0/2)</strong>?",
        choices: ["\u22121", "0", "1", "\u221a2/2"],
        correct: 2,
        explain: "At \u03c0/2 radians (90\u00b0), the point on the unit circle is (0, 1), so sin(\u03c0/2) = 1.",
        ka: { label: "The unit circle", url: "https://www.khanacademy.org/math/trigonometry" }
      }
    ],
    tracks: [
      {
        tier: "HS Base",
        focus: "Algebra, functions & right-triangle trig",
        start: { name: "Algebra 2", url: "https://www.khanacademy.org/math/algebra2" },
        next: { name: "Trigonometry", url: "https://www.khanacademy.org/math/trigonometry" }
      },
      {
        tier: "HS / AP",
        focus: "Trig identities, logs, limits & derivatives",
        start: { name: "Precalculus", url: "https://www.khanacademy.org/math/precalculus" },
        next: { name: "AP Calculus AB", url: "https://www.khanacademy.org/math/ap-calculus-ab" }
      },
      {
        tier: "College 1",
        focus: "Calculus I, derivatives & integrals",
        start: { name: "AP Calculus AB", url: "https://www.khanacademy.org/math/ap-calculus-ab" },
        next: { name: "AP Calculus BC", url: "https://www.khanacademy.org/math/ap-calculus-bc" }
      }
    ]
  },

  Physics: {
    symbol: "\u269b",
    logoClass: "logo-physics",
    accent: "#0d9488",
    tagline: "Motion, forces, and the circuits behind them.",
    questions: [
      {
        prompt: "A cart starts from rest and accelerates at <strong>4 m/s\u00b2</strong> for <strong>3 s</strong>. What is its final velocity?",
        choices: ["7 m/s", "12 m/s", "18 m/s", "36 m/s"],
        correct: 1,
        explain: "Use v = u + at. Starting from rest, v = 0 + (4)(3) = 12 m/s.",
        ka: { label: "Kinematics", url: "https://www.khanacademy.org/science/highschool-physics" }
      },
      {
        prompt: "A resistor is connected to a fixed-voltage supply. If its resistance is <strong>doubled</strong>, what happens to the current?",
        choices: ["It doubles", "It halves", "It quadruples", "It stays the same"],
        correct: 1,
        explain: "Ohm&rsquo;s law says I = V / R. With V fixed and R doubled, the current becomes half as large.",
        ka: { label: "Circuits", url: "https://www.khanacademy.org/science/ap-physics-2" }
      },
      {
        prompt: "A ball rolls off a <strong>20 m</strong> high table horizontally. Using g = 10 m/s\u00b2, how long does it take to reach the ground?",
        choices: ["1 s", "2 s", "3 s", "4 s"],
        correct: 1,
        explain: "Vertical motion starts from rest: h = \u00bdgt\u00b2, so 20 = 5t\u00b2. Then t\u00b2 = 4 and t = 2 s.",
        ka: { label: "Projectile motion", url: "https://www.khanacademy.org/science/highschool-physics" }
      },
      {
        prompt: "A <strong>2 kg</strong> cart moving at <strong>3 m/s</strong> hits a stationary <strong>4 kg</strong> cart and they stick together. What is their combined speed?",
        choices: ["0.5 m/s", "1 m/s", "1.5 m/s", "3 m/s"],
        correct: 1,
        explain: "Momentum is conserved: (2)(3) + (4)(0) = (6)v. So 6 = 6v and v = 1 m/s.",
        ka: { label: "Momentum & collisions", url: "https://www.khanacademy.org/science/ap-physics-1" }
      },
      {
        prompt: "A <strong>12 V</strong> battery is connected across a <strong>4 \u03a9</strong> resistor. What current flows?",
        choices: ["0.3 A", "3 A", "8 A", "48 A"],
        correct: 1,
        explain: "I = V / R = 12 / 4 = 3 A.",
        ka: { label: "Ohm&rsquo;s law", url: "https://www.khanacademy.org/science/ap-physics-2" }
      },
      {
        prompt: "A constant force of <strong>10 N</strong> moves a box <strong>3 m</strong> in the direction of the force. How much work is done?",
        choices: ["3.3 J", "13 J", "30 J", "300 J"],
        correct: 2,
        explain: "Work = force \u00d7 distance when they point the same way: W = (10)(3) = 30 J.",
        ka: { label: "Work & energy", url: "https://www.khanacademy.org/science/highschool-physics" }
      },
      {
        prompt: "A motor does <strong>600 J</strong> of work in <strong>4 s</strong>. What is its power?",
        choices: ["60 W", "150 W", "240 W", "2400 W"],
        correct: 1,
        explain: "Power = work / time = 600 J / 4 s = 150 W.",
        ka: { label: "Power", url: "https://www.khanacademy.org/science/highschool-physics" }
      },
      {
        prompt: "A wave has a frequency of <strong>5 Hz</strong> and a wavelength of <strong>2 m</strong>. What is its speed?",
        choices: ["2.5 m/s", "5 m/s", "10 m/s", "20 m/s"],
        correct: 2,
        explain: "Wave speed = frequency \u00d7 wavelength, so v = (5)(2) = 10 m/s.",
        ka: { label: "Waves", url: "https://www.khanacademy.org/science/highschool-physics" }
      },
      {
        prompt: "A rock is dropped from rest at a height of <strong>45 m</strong>. Using g = 10 m/s\u00b2, how long until it hits the ground?",
        choices: ["2 s", "3 s", "4.5 s", "9 s"],
        correct: 1,
        explain: "For free fall from rest, h = \u00bdgt\u00b2. So 45 = 5t\u00b2, giving t\u00b2 = 9 and t = 3 s.",
        ka: { label: "Free fall", url: "https://www.khanacademy.org/science/highschool-physics" }
      },
      {
        prompt: "A <strong>6 kg</strong> object experiences a net force of <strong>18 N</strong>. What is its acceleration?",
        choices: ["0.33 m/s\u00b2", "3 m/s\u00b2", "6 m/s\u00b2", "12 m/s\u00b2"],
        correct: 1,
        explain: "Newton&rsquo;s second law: a = F / m = 18 / 6 = 3 m/s\u00b2.",
        ka: { label: "Newton&rsquo;s laws", url: "https://www.khanacademy.org/science/highschool-physics" }
      },
      {
        prompt: "What is the kinetic energy of a <strong>2 kg</strong> object moving at <strong>4 m/s</strong>?",
        choices: ["4 J", "8 J", "16 J", "32 J"],
        correct: 2,
        explain: "Kinetic energy = \u00bdmv\u00b2 = \u00bd(2)(4)\u00b2 = 16 J.",
        ka: { label: "Kinetic energy", url: "https://www.khanacademy.org/science/highschool-physics" }
      },
      {
        prompt: "A sample has a mass of <strong>300 g</strong> and a volume of <strong>100 cm\u00b3</strong>. What is its density?",
        choices: ["0.33 g/cm\u00b3", "3 g/cm\u00b3", "30 g/cm\u00b3", "300 g/cm\u00b3"],
        correct: 1,
        explain: "Density = mass / volume = 300 g / 100 cm\u00b3 = 3 g/cm\u00b3.",
        ka: { label: "Density", url: "https://www.khanacademy.org/science/highschool-physics" }
      }
    ],
    tracks: [
      {
        tier: "HS Base",
        focus: "Kinematics, forces & energy",
        start: { name: "High School Physics", url: "https://www.khanacademy.org/science/highschool-physics" },
        next: { name: "AP Physics 1", url: "https://www.khanacademy.org/science/ap-physics-1" }
      },
      {
        tier: "HS / AP",
        focus: "Momentum, rotation & circuits",
        start: { name: "AP Physics 1", url: "https://www.khanacademy.org/science/ap-physics-1" },
        next: { name: "AP Physics 2", url: "https://www.khanacademy.org/science/ap-physics-2" }
      },
      {
        tier: "College 1",
        focus: "Calculus-based mechanics & E&M",
        start: { name: "AP Physics C: Mechanics", url: "https://www.khanacademy.org/science/ap-physics-c-mechanics" },
        next: { name: "AP Physics C: E&M", url: "https://www.khanacademy.org/science/ap-physics-c-electricity-and-magnetism" }
      }
    ]
  },

  Chemistry: {
    symbol: "\u2b21",
    logoClass: "logo-chemistry",
    accent: "#d97706",
    tagline: "Bonding, moles, and reactions, step by step.",
    questions: [
      {
        prompt: "How many moles are in <strong>36 g of H<sub>2</sub>O</strong>? (Molar mass = 18 g/mol)",
        choices: ["0.5 mol", "1.0 mol", "2.0 mol", "18 mol"],
        correct: 2,
        explain: "Moles = mass / molar mass = 36 g / 18 g/mol = 2.0 mol.",
        ka: { label: "The mole concept", url: "https://www.khanacademy.org/science/chemistry" }
      },
      {
        prompt: "Two atoms share electrons, but the sharing is <strong>unequal</strong>. What type of bond is this?",
        choices: ["Ionic", "Nonpolar covalent", "Polar covalent", "Metallic"],
        correct: 2,
        explain: "Unequal sharing creates a dipole, so the bond is polar covalent. Equal sharing would be nonpolar covalent; electron transfer would be ionic.",
        ka: { label: "Chemical bonds", url: "https://www.khanacademy.org/science/ap-chemistry-beta" }
      },
      {
        prompt: "A solution has a <strong>pH of 3</strong>. What is the hydrogen-ion concentration?",
        choices: ["1 \u00d7 10<sup>\u22121</sup> M", "1 \u00d7 10<sup>\u22123</sup> M", "3 \u00d7 10<sup>\u22121</sup> M", "1 \u00d7 10<sup>3</sup> M"],
        correct: 1,
        explain: "pH = \u2212log[H\u207a], so [H\u207a] = 10<sup>\u2212pH</sup> = 10\u207b\u00b3 = 1 \u00d7 10\u207b\u00b3 M.",
        ka: { label: "Acids & bases", url: "https://www.khanacademy.org/science/chemistry" }
      },
      {
        prompt: "In <strong>2H<sub>2</sub> + O<sub>2</sub> \u2192 2H<sub>2</sub>O</strong>, how many moles of O<sub>2</sub> react completely with <strong>4 moles of H<sub>2</sub></strong>?",
        choices: ["1 mol", "2 mol", "4 mol", "8 mol"],
        correct: 1,
        explain: "The ratio is 2 mol H\u2082 to 1 mol O\u2082. Doubling the hydrogen to 4 mol requires 2 mol O\u2082.",
        ka: { label: "Stoichiometry", url: "https://www.khanacademy.org/science/ap-chemistry-beta" }
      },
      {
        prompt: "A gas occupies <strong>3 L at 2 atm</strong>. At constant temperature, it is compressed to <strong>1 L</strong>. What is the new pressure?",
        choices: ["0.67 atm", "2 atm", "6 atm", "12 atm"],
        correct: 2,
        explain: "Boyle&rsquo;s law: P\u2081V\u2081 = P\u2082V\u2082. So (2)(3) = P\u2082(1), giving P\u2082 = 6 atm.",
        ka: { label: "Gas laws", url: "https://www.khanacademy.org/science/chemistry" }
      },
      {
        prompt: "An atom has an atomic number of <strong>17</strong>. How many protons does it have?",
        choices: ["7", "17", "18", "35"],
        correct: 1,
        explain: "The atomic number is the number of protons in the nucleus, so this atom has 17 protons. (It is chlorine.)",
        ka: { label: "Atomic structure", url: "https://www.khanacademy.org/science/chemistry" }
      },
      {
        prompt: "A covalent bond typically forms between...",
        choices: ["a metal and a nonmetal", "two nonmetals", "two metals", "a noble gas and a metal"],
        correct: 1,
        explain: "Covalent bonds form when nonmetals share electrons. Metal + nonmetal usually forms an ionic bond.",
        ka: { label: "Bonding", url: "https://www.khanacademy.org/science/ap-chemistry-beta" }
      },
      {
        prompt: "What is the molar mass of <strong>CO<sub>2</sub></strong>? (C = 12, O = 16 g/mol)",
        choices: ["28 g/mol", "32 g/mol", "44 g/mol", "48 g/mol"],
        correct: 2,
        explain: "CO\u2082 contains one carbon and two oxygens: 12 + 2(16) = 44 g/mol.",
        ka: { label: "Molar mass", url: "https://www.khanacademy.org/science/chemistry" }
      },
      {
        prompt: "How many moles of solute are in <strong>2 L</strong> of a <strong>0.5 M</strong> solution?",
        choices: ["0.25 mol", "0.5 mol", "1 mol", "4 mol"],
        correct: 2,
        explain: "Moles = molarity \u00d7 volume in litres = (0.5)(2) = 1 mol.",
        ka: { label: "Molarity", url: "https://www.khanacademy.org/science/chemistry" }
      },
      {
        prompt: "In redox chemistry, <strong>oxidation</strong> is the...",
        choices: ["gain of electrons", "loss of electrons", "gain of protons", "sharing of neutrons"],
        correct: 1,
        explain: "Remember OIL RIG: Oxidation Is Loss, Reduction Is Gain of electrons.",
        ka: { label: "Redox reactions", url: "https://www.khanacademy.org/science/ap-chemistry-beta" }
      },
      {
        prompt: "A solution with a <strong>pH of 7</strong> at 25 \u00b0C is...",
        choices: ["acidic", "basic", "neutral", "amphoteric"],
        correct: 2,
        explain: "At 25 \u00b0C, pH 7 means [H\u207a] = [OH\u207b], which is neutral. Below 7 is acidic; above 7 is basic.",
        ka: { label: "pH scale", url: "https://www.khanacademy.org/science/chemistry" }
      },
      {
        prompt: "At STP, one mole of an ideal gas occupies about...",
        choices: ["2.24 L", "11.2 L", "22.4 L", "44.8 L"],
        correct: 2,
        explain: "The molar volume of an ideal gas at standard temperature and pressure is about 22.4 L per mole.",
        ka: { label: "Ideal gas law", url: "https://www.khanacademy.org/science/chemistry" }
      }
    ],
    tracks: [
      {
        tier: "HS Base",
        focus: "Atoms, bonding & the mole",
        start: { name: "High School Chemistry", url: "https://www.khanacademy.org/science/chemistry" },
        next: { name: "AP Chemistry", url: "https://www.khanacademy.org/science/ap-chemistry-beta" }
      },
      {
        tier: "HS / AP",
        focus: "Stoichiometry, thermo & kinetics",
        start: { name: "AP Chemistry", url: "https://www.khanacademy.org/science/ap-chemistry-beta" },
        next: { name: "General Chemistry", url: "https://www.khanacademy.org/science/general-chemistry" }
      },
      {
        tier: "College 1",
        focus: "Equilibrium, acids/bases & redox",
        start: { name: "General Chemistry", url: "https://www.khanacademy.org/science/general-chemistry" },
        next: { name: "Organic Chemistry", url: "https://www.khanacademy.org/science/organic-chemistry" }
      }
    ]
  }
};

function tierIndex(score, total) {
  const ratio = total ? score / total : 0;
  if (ratio >= 0.8) return 2;
  if (ratio >= 0.4) return 1;
  return 0;
}

function getClientQuestions(subj) {
  const model = SUBJECTS[subj];
  if (!model) return null;
  return model.questions.map((q) => ({
    prompt: q.prompt,
    choices: q.choices
  }));
}

function buildPlanData(profile, examResults) {
  const total = Math.round((profile.hours || 2.0) * 60);
  const mMin = Math.round(total * 0.4);
  const pMin = Math.round(total * 0.35);
  const cMin = Math.max(0, total - mMin - pMin);
  const mins = { Math: mMin, Physics: pMin, Chemistry: cMin };

  const blocks = ORDER.map((subj) => {
    const res = examResults[subj] || { score: 0, levelIndex: 0 };
    const track = SUBJECTS[subj].tracks[res.levelIndex || 0];
    const percent = total ? Math.round((mins[subj] / total) * 100) : 0;
    return {
      subject: subj,
      symbol: SUBJECTS[subj].symbol,
      logoClass: SUBJECTS[subj].logoClass,
      accent: SUBJECTS[subj].accent,
      score: res.score,
      totalQuestions: SUBJECTS[subj].questions.length,
      levelIndex: res.levelIndex,
      tier: track.tier,
      focus: track.focus,
      minutes: mins[subj],
      percent,
      start: track.start,
      next: track.next
    };
  });

  const avgScore = Math.round(
    (ORDER.reduce((acc, s) => acc + (examResults[s] ? examResults[s].score : 0), 0) / ORDER.length) * 10
  ) / 10;

  return {
    totalMinutes: total,
    averageScore: avgScore,
    perTest: SUBJECTS.Math.questions.length,
    blocks
  };
}

module.exports = {
  ORDER,
  SUBJECTS,
  tierIndex,
  getClientQuestions,
  buildPlanData
};
