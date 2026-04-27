/**
 * ═══════════════════════════════════════════════════════════
 *  SMART CHEMISTRY ENGINE
 *  - Recursive formula parser (handles Fe2(SO4)3, Ca(OH)2, etc.)
 *  - Gaussian elimination balancer (arbitrary equations)
 *  - Product predictor (from reactants only)
 *  - Reaction type classifier
 * ═══════════════════════════════════════════════════════════
 */

// ─── 1. FORMULA PARSER ──────────────────────────────────────────────────────

/**
 * Parses a chemical formula recursively, handling nested parentheses.
 * e.g. "Fe2(SO4)3" → { Fe:2, S:3, O:12 }
 */
const PERIODIC_TABLE = new Set([
  'H','He','Li','Be','B','C','N','O','F','Ne','Na','Mg','Al','Si','P','S','Cl','Ar',
  'K','Ca','Sc','Ti','V','Cr','Mn','Fe','Co','Ni','Cu','Zn','Ga','Ge','As','Se','Br','Kr',
  'Rb','Sr','Y','Zr','Nb','Mo','Tc','Ru','Rh','Pd','Ag','Cd','In','Sn','Sb','Te','I','Xe',
  'Cs','Ba','La','Ce','Pr','Nd','Pm','Sm','Eu','Gd','Tb','Dy','Ho','Er','Tm','Yb','Lu',
  'Hf','Ta','W','Re','Os','Ir','Pt','Au','Hg','Tl','Pb','Bi','Po','At','Rn',
  'Fr','Ra','Ac','Th','Pa','U','Np','Pu','Am','Cm','Bk','Cf','Es','Fm','Md','No','Lr',
  'Rf','Db','Sg','Bh','Hs','Mt','Ds','Rg','Cn','Nh','Fl','Mc','Lv','Ts','Og'
]);

function parseFormula(formula) {
  const stack = [{}];
  let i = 0;

  while (i < formula.length) {
    if (formula[i] === '(') {
      stack.push({});
      i++;
    } else if (formula[i] === ')') {
      i++;
      // read multiplier after closing paren
      let numStr = '';
      while (i < formula.length && /\d/.test(formula[i])) { numStr += formula[i++]; }
      const mul = numStr ? parseInt(numStr) : 1;
      const top = stack.pop();
      const cur = stack[stack.length - 1];
      for (const el in top) cur[el] = (cur[el] || 0) + top[el] * mul;
    } else if (/[A-Z]/.test(formula[i])) {
      let el = formula[i++];
      while (i < formula.length && /[a-z]/.test(formula[i])) el += formula[i++];
      
      if (!PERIODIC_TABLE.has(el)) {
        throw new Error(`Invalid element '${el}'. This does not exist in the periodic table.`);
      }

      let numStr = '';
      while (i < formula.length && /\d/.test(formula[i])) numStr += formula[i++];
      const count = numStr ? parseInt(numStr) : 1;
      const cur = stack[stack.length - 1];
      cur[el] = (cur[el] || 0) + count;
    } else {
      i++; // skip unexpected chars
    }
  }
  return stack[0];
}

// ─── 2. GCD / LCM UTILITIES ─────────────────────────────────────────────────

function gcd(a, b) { return b === 0 ? a : gcd(b, a % b); }
function lcm(a, b) { return (a * b) / gcd(a, b); }

function gcdArray(arr) {
  return arr.reduce((a, b) => gcd(Math.abs(a), Math.abs(b)));
}

// ─── 3. GAUSSIAN ELIMINATION BALANCER ───────────────────────────────────────

/**
 * Balances an equation using Gaussian elimination over rationals.
 * Accepts full equation string with '=' or '=>' or '→'
 */
function balanceEquation(equationStr) {
  try {
    // Normalize separators
    let eq = equationStr
      .replace(/→|⟶|->|=>|≡/g, '=')
      .replace(/·/g, '')
      .trim();

    // Handle reactants-only input (no '=')
    if (!eq.includes('=')) {
      return predictAndBalance(eq);
    }

    const [leftStr, rightStr] = eq.split('=');
    const reactants = leftStr.split('+').map(s => s.trim().replace(/^\d+/, '')).filter(Boolean);
    const products  = rightStr.split('+').map(s => s.trim().replace(/^\d+/, '')).filter(Boolean);

    return doBalance(reactants, products);
  } catch (err) {
    return { status: 'error', message: err.message };
  }
}

function doBalance(reactants, products) {
  const allCompounds = [...reactants, ...products];
  const nR = reactants.length;
  const nP = products.length;
  const n  = allCompounds.length;

  // Collect all elements
  const elementSet = new Set();
  const parsed = allCompounds.map(c => {
    const p = parseFormula(c.replace(/^\d+/, '')); // strip leading coeff
    Object.keys(p).forEach(el => elementSet.add(el));
    return p;
  });

  const elements = [...elementSet];
  const m = elements.length;

  // Build matrix: rows = elements, cols = compounds (reactants positive, products negative)
  // We solve Ax = 0
  // Matrix augmented for row reduction
  const mat = [];
  for (let r = 0; r < m; r++) {
    const row = [];
    for (let c = 0; c < n; c++) {
      const sign = c < nR ? 1 : -1;
      row.push((parsed[c][elements[r]] || 0) * sign);
    }
    mat.push(row);
  }

  // Gaussian elimination to find null space vector
  const coeffs = gaussianNullSpace(mat, n);

  if (!coeffs) {
    return { status: 'error', message: 'Cannot balance this equation. Check the formula for typos.' };
  }

  // Build result strings
  const lhs = reactants.map((r, i) => (coeffs[i] !== 1 ? coeffs[i] : '') + r).join(' + ');
  const rhs = products.map((p, i) => {
    const c = coeffs[nR + i];
    return (c !== 1 ? c : '') + p;
  }).join(' + ');

  const balanced = `${lhs} → ${rhs}`;

  // Classify reaction type
  const reactionType = classifyReaction(reactants, products, coeffs, balanced);
  const info = reactionInfo(reactionType, reactants, products);

  return {
    status: 'success',
    balanced,
    coefficients: { reactants: coeffs.slice(0, nR), products: coeffs.slice(nR) },
    reactionType,
    description: info.description,
    example: info.example,
  };
}

/**
 * Gaussian elimination to find the integer null-space vector.
 * Returns integer coefficients scaled to the smallest whole numbers.
 */
function gaussianNullSpace(mat, n) {
  const m = mat.length;
  // Work with fractions as [numerator, denominator]
  // Convert to fraction matrix
  let A = mat.map(row => row.map(v => [v, 1]));

  const pivot_cols = [];
  let row = 0;

  for (let col = 0; col < n - 1 && row < m; col++) {
    // Find pivot
    let pivotRow = -1;
    for (let r = row; r < m; r++) {
      if (A[r][col][0] !== 0) { pivotRow = r; break; }
    }
    if (pivotRow === -1) continue;

    [A[row], A[pivotRow]] = [A[pivotRow], A[row]];
    pivot_cols.push(col);

    // Scale pivot row
    const pivVal = A[row][col];
    A[row] = A[row].map(v => fracDiv(v, pivVal));

    // Eliminate column
    for (let r = 0; r < m; r++) {
      if (r === row) continue;
      const factor = A[r][col];
      A[r] = A[r].map((v, c) => fracSub(v, fracMul(factor, A[row][c])));
    }
    row++;
  }

  // Free variable is the last column (n-1)
  // Express each pivot variable in terms of free variable
  const coeffsFrac = new Array(n).fill([1, 1]);
  coeffsFrac[n - 1] = [1, 1]; // set free variable = 1

  for (let i = pivot_cols.length - 1; i >= 0; i--) {
    const pc = pivot_cols[i];
    let val = [0, 1];
    for (let c = pc + 1; c < n; c++) {
      val = fracAdd(val, fracMul(A[i][c], coeffsFrac[c]));
    }
    coeffsFrac[pc] = fracNeg(val);
  }

  // Convert fractions to integers by scaling by LCM of all denominators
  const denoms = coeffsFrac.map(f => Math.abs(f[1]));
  const scaleLcm = denoms.reduce(lcm);
  let coeffs = coeffsFrac.map(f => Math.round((f[0] * scaleLcm) / f[1]));

  // Ensure all positive
  if (coeffs.some(c => c < 0)) coeffs = coeffs.map(c => -c);
  if (coeffs.some(c => c <= 0)) return null;

  // Reduce by GCD
  const g = gcdArray(coeffs);
  coeffs = coeffs.map(c => c / g);

  return coeffs;
}

// ─── Fraction arithmetic ─────────────────────────────────────────────────────
function fracAdd(a, b) { return [a[0]*b[1] + b[0]*a[1], a[1]*b[1]]; }
function fracSub(a, b) { return [a[0]*b[1] - b[0]*a[1], a[1]*b[1]]; }
function fracMul(a, b) { return [a[0]*b[0], a[1]*b[1]]; }
function fracDiv(a, b) { return [a[0]*b[1], a[1]*b[0]]; }
function fracNeg(a)    { return [-a[0], a[1]]; }

// ─── 4. PRODUCT PREDICTOR ────────────────────────────────────────────────────

const DIATOMIC = new Set(['H2','O2','N2','F2','Cl2','Br2','I2']);

/**
 * Tries to predict products from reactants only, then balance.
 */
function predictAndBalance(reactantStr) {
  const reactants = reactantStr.split('+').map(s => s.trim().replace(/^\d+/, '')).filter(Boolean);

  // Try known reaction patterns
  const result = tryPredictProducts(reactants);
  if (result) {
    const balanced = doBalance(result.reactants, result.products);
    if (balanced.status === 'success') {
      balanced.predicted = true;
      balanced.note = result.note;
    }
    return balanced;
  }

  return {
    status: 'error',
    message: 'Cannot auto-predict products for this combination. Please enter the full equation (reactants = products).',
    hint: 'Example: H2 + O2 = H2O  or  CH4 + O2 = CO2 + H2O'
  };
}

function tryPredictProducts(reactants) {
  const parsed = reactants.map(r => ({ formula: r, atoms: parseFormula(r) }));
  const formulas = reactants.map(r => r.replace(/\s/g,''));

  // ── Combustion: CxHy or CxHyOz + O2 ──
  if (formulas.includes('O2') || formulas.includes('O2')) {
    const fuel = reactants.find(r => {
      const a = parseFormula(r);
      return a.C && a.H;
    });
    if (fuel) {
      const a = parseFormula(fuel);
      const products = a.O
        ? ['CO2', 'H2O']  // already has oxygen (e.g. glucose)
        : ['CO2', 'H2O'];
      return {
        reactants,
        products,
        note: '🔥 Combustion reaction'
      };
    }
  }

  // ── Synthesis: A + B → AB (two single elements) ──
  const elementalReactants = parsed.filter(p => {
    const keys = Object.keys(p.atoms);
    return keys.length === 1;
  });
  if (elementalReactants.length === reactants.length && reactants.length === 2) {
    const el1 = Object.keys(parsed[0].atoms)[0];
    const el2 = Object.keys(parsed[1].atoms)[0];
    const product = combineElements(el1, el2);
    if (product) {
      return { reactants, products: [product], note: '⚡ Synthesis reaction' };
    }
  }

  // ── Metal + Acid → Salt + H2 ──
  const metals  = ['Na','K','Ca','Mg','Al','Zn','Fe','Cu','Li'];
  const metalR  = reactants.find(r => metals.includes(r.trim()));
  const acidR   = reactants.find(r => {
    const a = parseFormula(r);
    return a.H && (a.Cl || a.S || a.N || a.P);
  });
  if (metalR && acidR) {
    const metal = metalR.trim();
    const acidAtoms = parseFormula(acidR);
    let salt = '';
    if (acidAtoms.Cl) salt = getSalt(metal, 'Cl');
    else if (acidAtoms.S) salt = getSalt(metal, 'SO4');
    else if (acidAtoms.N) salt = getSalt(metal, 'NO3');
    if (salt) {
      return {
        reactants, products: [salt, 'H2'],
        note: '⚗️ Single displacement (metal + acid)'
      };
    }
  }

  // ── Decomposition H2O2 → H2O + O2 ──
  if (formulas.length === 1 && formulas[0] === 'H2O2') {
    return { reactants: ['H2O2'], products: ['H2O', 'O2'], note: '💥 Decomposition reaction' };
  }

  // ── Water decomposition ──
  if (formulas.length === 1 && formulas[0] === 'H2O') {
    return { reactants: ['H2O'], products: ['H2', 'O2'], note: '⚡ Electrolytic decomposition' };
  }

  // ── Acid + Base (Neutralization) ──
  const bases = ['NaOH','KOH','Ca(OH)2','Mg(OH)2','Al(OH)3','NH3'];
  const acids = ['HCl','H2SO4','HNO3','H3PO4','HBr','HI','CH3COOH'];
  const acid = reactants.find(r => acids.includes(r.trim()));
  const base = reactants.find(r => bases.some(b => r.trim().startsWith(b.split('(')[0])));
  if (acid && base) {
    const acidA = parseFormula(acid);
    const baseF = base.trim();
    let salt = '';
    let water = 'H2O';
    if (acidA.Cl) {
      if (baseF.startsWith('Na')) salt = 'NaCl';
      else if (baseF.startsWith('K')) salt = 'KCl';
      else if (baseF.startsWith('Ca')) salt = 'CaCl2';
      else if (baseF.startsWith('Mg')) salt = 'MgCl2';
      else if (baseF.startsWith('Al')) salt = 'AlCl3';
    } else if (acidA.S) {
      if (baseF.startsWith('Na')) salt = 'Na2SO4';
      else if (baseF.startsWith('K')) salt = 'K2SO4';
    } else if (acidA.N) {
      if (baseF.startsWith('Na')) salt = 'NaNO3';
      else if (baseF.startsWith('K')) salt = 'KNO3';
    }
    if (salt) {
      return { reactants, products: [salt, water], note: '🧪 Neutralization (acid + base)' };
    }
    // Generic fallback for NH3
    if (base === 'NH3' && acid === 'HCl') {
      return { reactants, products: ['NH4Cl'], note: '🧪 Neutralization' };
    }
  }

  // ── Double displacement (two ionic compounds) ──
  // e.g. NaCl + AgNO3 → NaNO3 + AgCl
  if (reactants.length === 2) {
    const a = parseFormula(reactants[0]);
    const b = parseFormula(reactants[1]);
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length >= 2 && keysB.length >= 2) {
      // Try to swap: reactants 0 = M1X1, reactants 1 = M2X2 → M1X2 + M2X1
      // This is simplified — just return as double displacement without predicting
      return null;
    }
  }

  return null;
}

/** Combine two elements into a simple binary compound */
function combineElements(el1, el2) {
  const compounds = {
    'H+O': 'H2O', 'O+H': 'H2O',
    'H+Cl': 'HCl', 'Cl+H': 'HCl',
    'H+N': 'NH3', 'N+H': 'NH3',
    'H+S': 'H2S', 'S+H': 'H2S',
    'H+F': 'HF',  'F+H': 'HF',
    'H+Br': 'HBr', 'Br+H': 'HBr',
    'H+I': 'HI',  'I+H': 'HI',
    'N+O': 'NO',  'O+N': 'NO',
    'C+O': 'CO2', 'O+C': 'CO2',
    'S+O': 'SO2', 'O+S': 'SO2',
    'Na+Cl': 'NaCl', 'Cl+Na': 'NaCl',
    'K+Cl': 'KCl', 'Cl+K': 'KCl',
    'Ca+O': 'CaO', 'O+Ca': 'CaO',
    'Mg+O': 'MgO', 'O+Mg': 'MgO',
    'Al+O': 'Al2O3', 'O+Al': 'Al2O3',
    'Fe+O': 'Fe2O3', 'O+Fe': 'Fe2O3',
    'Fe+S': 'FeS',  'S+Fe': 'FeS',
    'Cu+O': 'CuO',  'O+Cu': 'CuO',
    'Zn+O': 'ZnO',  'O+Zn': 'ZnO',
    'P+O': 'P2O5', 'O+P': 'P2O5',
  };
  return compounds[`${el1}+${el2}`] || null;
}

function getSalt(metal, anion) {
  const salts = {
    'Na+Cl': 'NaCl', 'K+Cl': 'KCl', 'Ca+Cl': 'CaCl2',
    'Mg+Cl': 'MgCl2', 'Al+Cl': 'AlCl3', 'Zn+Cl': 'ZnCl2',
    'Fe+Cl': 'FeCl3', 'Na+SO4': 'Na2SO4', 'K+SO4': 'K2SO4',
    'Ca+SO4': 'CaSO4', 'Mg+SO4': 'MgSO4', 'Zn+SO4': 'ZnSO4',
    'Fe+SO4': 'FeSO4', 'Na+NO3': 'NaNO3', 'K+NO3': 'KNO3',
    'Ca+NO3': 'Ca(NO3)2', 'Mg+NO3': 'Mg(NO3)2',
  };
  return salts[`${metal}+${anion}`] || `${metal}${anion}`;
}

// ─── 5. REACTION CLASSIFIER ──────────────────────────────────────────────────

function classifyReaction(reactants, products, coeffs, balanced) {
  const nR = reactants.length, nP = products.length;
  const rStr = reactants.join('+').toLowerCase();
  const pStr = products.join('+').toLowerCase();

  // Combustion
  if (reactants.some(r => r.includes('O2') || r === 'O2') &&
      products.some(p => p === 'CO2' || p.includes('CO2')) &&
      products.some(p => p === 'H2O' || p.includes('H2O'))) {
    return 'Combustion';
  }

  // Neutralization
  if (products.some(p => p === 'H2O') &&
      products.some(p => /[A-Z][a-z]*(Cl|SO4|NO3|Br|I|CO3|PO4)/.test(p))) {
    return 'Neutralization';
  }

  // Synthesis
  if (nR >= 2 && nP === 1) return 'Synthesis';

  // Decomposition
  if (nR === 1 && nP >= 2) return 'Decomposition';

  // Single displacement
  if (nR === 2 && nP === 2) {
    const rAtoms = reactants.map(r => Object.keys(parseFormula(r)));
    if (rAtoms.some(a => a.length === 1)) return 'Single Displacement';
    return 'Double Displacement';
  }

  return 'Redox / Other';
}

function reactionInfo(type, reactants, products) {
  const info = {
    'Combustion':         { description: '🔥 Combustion — fuel burns in oxygen to produce CO₂ and H₂O.', example: 'CH₄ + O₂ → CO₂ + H₂O' },
    'Synthesis':          { description: '⚡ Synthesis — two or more substances combine to form one product.', example: '2Na + Cl₂ → 2NaCl' },
    'Decomposition':      { description: '💥 Decomposition — one compound breaks down into simpler substances.', example: '2H₂O₂ → 2H₂O + O₂' },
    'Single Displacement':{ description: '⚗️ Single Displacement — one element replaces another in a compound.', example: 'Zn + 2HCl → ZnCl₂ + H₂' },
    'Double Displacement':{ description: '🔄 Double Displacement (Metathesis) — ions are exchanged between two compounds.', example: 'NaCl + AgNO₃ → NaNO₃ + AgCl' },
    'Neutralization':     { description: '🧪 Neutralization — acid reacts with base to form salt and water.', example: 'HCl + NaOH → NaCl + H₂O' },
    'Redox / Other':      { description: '⚛️ Redox or complex reaction — involves electron transfer between species.', example: 'Fe₂O₃ + 3CO → 2Fe + 3CO₂' },
  };
  return info[type] || info['Redox / Other'];
}

// ─── 6. COMPOUND ANALYZER ───────────────────────────────────────────────────

const ATOMIC_MASS = {
  H:1.008, He:4.003, Li:6.941, Be:9.012, B:10.811, C:12.011, N:14.007,
  O:15.999, F:18.998, Ne:20.18, Na:22.99, Mg:24.305, Al:26.982, Si:28.086,
  P:30.974, S:32.065, Cl:35.453, Ar:39.948, K:39.098, Ca:40.078, Sc:44.956,
  Ti:47.867, V:50.942, Cr:51.996, Mn:54.938, Fe:55.845, Co:58.933, Ni:58.693,
  Cu:63.546, Zn:65.38, Ga:69.723, Ge:72.64, As:74.922, Se:78.96, Br:79.904,
  Kr:83.798, Rb:85.468, Sr:87.62, Y:88.906, Zr:91.224, Nb:92.906, Mo:95.96,
  Ag:107.868, Cd:112.411, In:114.818, Sn:118.71, Sb:121.76, Te:127.6,
  I:126.904, Xe:131.293, Cs:132.905, Ba:137.327, La:138.905, Ce:140.116,
  Hg:200.59, Tl:204.383, Pb:207.2, Bi:208.98, Au:196.967, Pt:195.084,
  Ir:192.217, Os:190.23, Re:186.207, W:183.84, Ta:180.948, Hf:178.49,
};

function analyzeCompound(formula) {
  try {
    const atoms = parseFormula(formula);
    let molarMass = 0;
    const composition = {};

    for (const [el, count] of Object.entries(atoms)) {
      const mass = ATOMIC_MASS[el];
      if (!mass) throw new Error(`Unknown element: ${el}`);
      molarMass += mass * count;
    }

    for (const [el, count] of Object.entries(atoms)) {
      composition[el] = {
        count,
        massContribution: +(ATOMIC_MASS[el] * count).toFixed(3),
        percentByMass: +((ATOMIC_MASS[el] * count / molarMass) * 100).toFixed(2)
      };
    }

    return {
      status: 'success',
      formula,
      molarMass: +molarMass.toFixed(4),
      elements: atoms,
      composition,
    };
  } catch (err) {
    return { status: 'error', message: err.message };
  }
}

module.exports = { balanceEquation, analyzeCompound, parseFormula };
