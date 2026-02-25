
/**
 * RCC Structural Design Calculator
 * Built for 3rd Year Civil Engineering Projects
 * Calculations based on IS 456:2000 concepts
 * 
 * STRUCTURE:
 * - calculations/beam.js  → Beam design logic
 * - calculations/column.js → Column design logic
 * - calculations/slab.js  → Slab design logic
 * All merged into single JSX for artifact delivery.
 */

import { useState, useCallback, useRef, useMemo } from "react";

// ============================================================
// CALCULATION ENGINE — IS 456:2000 BASED
// ============================================================

/**
 * BEAM CALCULATIONS
 * Reference: IS 456:2000, Clause 38
 */
const beamCalc = {
  /**
   * Limiting neutral axis ratio (xu_max/d)
   * IS 456 Table C (Annex G)
   */
  limitingNAXRatio(fy) {
    if (fy === 250) return 0.53;
    if (fy === 415) return 0.48;
    if (fy === 500) return 0.46;
    return 0.46;
  },

  /**
   * Neutral axis depth (xu)
   * From force equilibrium: 0.87*fy*Ast = 0.36*fck*b*xu
   * => xu = (0.87 * fy * Ast) / (0.36 * fck * b)
   */
  neutralAxis(fy, Ast, fck, b) {
    return (0.87 * fy * Ast) / (0.36 * fck * b);
  },

  /**
   * Moment of resistance (Mu)
   * Mu = 0.87 * fy * Ast * (d - 0.42 * xu)
   */
  momentOfResistance(fy, Ast, d, xu) {
    return 0.87 * fy * Ast * (d - 0.42 * xu);
  },

  /**
   * Limiting Moment of Resistance
   * Mu_lim = 0.36 * (xu_max/d) * (1 - 0.42*(xu_max/d)) * fck * b * d^2
   */
  limitingMomentOfResistance(fck, b, d, xuMaxRatio) {
    return 0.36 * xuMaxRatio * (1 - 0.42 * xuMaxRatio) * fck * b * d * d;
  },

  /**
   * Maximum Bending Moment from loading
   * UDL: M = w*L^2/8
   * Point Load (centre): M = P*L/4
   */
  maxBendingMoment(loadType, load, span) {
    if (loadType === "udl") return (load * span * span) / 8;
    return (load * span) / 4;
  },

  /**
   * Required minimum steel area (IS 456 Cl. 26.5.1.1)
   * Ast_min = 0.85 * b * d / fy
   */
  minSteelArea(b, d, fy) {
    return (0.85 * b * d) / fy;
  },

  /**
   * Maximum steel area (IS 456 Cl. 26.5.1.1)
   * Ast_max = 0.04 * b * D
   */
  maxSteelArea(b, D) {
    return 0.04 * b * D;
  },

  /**
   * Full beam analysis
   */
  analyze(inputs) {
    const { b, d, D, fck, fy, Ast, cover, span, loadType, load, unitSystem } = inputs;
    const results = {};
    const steps = [];

    // Unit conversions — work internally in N and mm
    let _b = b, _d = d, _D = D, _fck = fck, _fy = fy, _Ast = Ast, _span = span, _load = load;
    if (unitSystem === "kNm") {
      _b = b * 1000;         // m → mm
      _d = d * 1000;
      _D = D * 1000;
      _span = span * 1000;   // m → mm
      _load = load * 1000;   // kN/m → N/mm or kN → N
    }

    // Step 1: Limiting NA ratio
    const xuMaxRatio = beamCalc.limitingNAXRatio(_fy);
    results.xuMaxRatio = xuMaxRatio;
    steps.push({
      label: "Limiting Neutral Axis Ratio (xu_max/d)",
      formula: "From IS 456 Table (fy = " + _fy + " N/mm²)",
      value: xuMaxRatio,
      unit: "",
    });

    // Step 2: Limiting NA depth
    const xuMax = xuMaxRatio * _d;
    results.xuMax = xuMax;
    steps.push({
      label: "Limiting NA Depth (xu_max)",
      formula: `xu_max = ${xuMaxRatio.toFixed(2)} × d = ${xuMaxRatio.toFixed(2)} × ${_d.toFixed(1)}`,
      value: xuMax,
      unit: "mm",
    });

    // Step 3: Actual NA depth
    const xu = beamCalc.neutralAxis(_fy, _Ast, _fck, _b);
    results.xu = xu;
    steps.push({
      label: "Actual Neutral Axis Depth (xu)",
      formula: `xu = (0.87 × fy × Ast) / (0.36 × fck × b) = (0.87 × ${_fy} × ${_Ast}) / (0.36 × ${_fck} × ${_b})`,
      value: xu,
      unit: "mm",
    });

    // Step 4: Section classification
    let sectionType;
    if (xu < xuMax * 0.99) sectionType = "Under-Reinforced";
    else if (xu > xuMax * 1.01) sectionType = "Over-Reinforced";
    else sectionType = "Balanced";
    results.sectionType = sectionType;
    steps.push({
      label: "Section Classification",
      formula: `xu (${xu.toFixed(1)} mm) ${xu < xuMax ? "<" : xu > xuMax ? ">" : "≈"} xu_max (${xuMax.toFixed(1)} mm)`,
      value: sectionType,
      unit: "",
      isText: true,
    });

    // Step 5: Moment of Resistance
    const xuForMR = Math.min(xu, xuMax); // use xu_max for over-reinforced
    const Mu = beamCalc.momentOfResistance(_fy, _Ast, _d, xuForMR);
    results.Mu = Mu;
    steps.push({
      label: "Moment of Resistance (Mu)",
      formula: `Mu = 0.87 × fy × Ast × (d - 0.42 × xu) = 0.87 × ${_fy} × ${_Ast} × (${_d.toFixed(1)} - 0.42 × ${xuForMR.toFixed(1)})`,
      value: Mu / 1e6,
      unit: "kN·m",
    });

    // Step 6: Applied Bending Moment
    const Mapplied = beamCalc.maxBendingMoment(loadType, _load, _span);
    results.Mapplied = Mapplied;
    steps.push({
      label: `Applied Bending Moment (${loadType === "udl" ? "UDL: wL²/8" : "Point: PL/4"})`,
      formula: loadType === "udl"
        ? `M = w × L² / 8 = ${_load.toFixed(2)} × ${_span.toFixed(0)}² / 8`
        : `M = P × L / 4 = ${_load.toFixed(2)} × ${_span.toFixed(0)} / 4`,
      value: Mapplied / 1e6,
      unit: "kN·m",
    });

    // Step 7: Tensile Force
    const T = 0.87 * _fy * _Ast;
    results.T = T;
    steps.push({
      label: "Tensile Force in Steel (T)",
      formula: `T = 0.87 × fy × Ast = 0.87 × ${_fy} × ${_Ast}`,
      value: T / 1000,
      unit: "kN",
    });

    // Step 8: Compressive Force
    const C = 0.36 * _fck * _b * xuForMR;
    results.C = C;
    steps.push({
      label: "Compressive Force in Concrete (C)",
      formula: `C = 0.36 × fck × b × xu = 0.36 × ${_fck} × ${_b} × ${xuForMR.toFixed(1)}`,
      value: C / 1000,
      unit: "kN",
    });

    // Step 9: Stress in steel
    const stressSteel = sectionType === "Over-Reinforced" ? _fy * (xu / xuMax) * 0.87 : 0.87 * _fy;
    results.stressSteel = stressSteel;
    steps.push({
      label: "Stress in Steel",
      formula: sectionType === "Over-Reinforced" ? `Reduced due to over-reinforcement` : `σs = 0.87 × fy = 0.87 × ${_fy}`,
      value: stressSteel,
      unit: "N/mm²",
    });

    // Step 10: Min/Max steel
    const AstMin = beamCalc.minSteelArea(_b, _d, _fy);
    const AstMax = beamCalc.maxSteelArea(_b, _D);
    results.AstMin = AstMin;
    results.AstMax = AstMax;
    steps.push({
      label: "Min Steel Area (IS 456 Cl.26.5.1)",
      formula: `Ast_min = 0.85 × b × d / fy = 0.85 × ${_b} × ${_d.toFixed(1)} / ${_fy}`,
      value: AstMin,
      unit: "mm²",
    });
    steps.push({
      label: "Max Steel Area (IS 456 Cl.26.5.1)",
      formula: `Ast_max = 0.04 × b × D = 0.04 × ${_b} × ${_D}`,
      value: AstMax,
      unit: "mm²",
    });

    // Safety Check
    const isSafe = Mu >= Mapplied && _Ast >= AstMin && _Ast <= AstMax;
    results.isSafe = isSafe;
    results.safetyRatio = Mu / Mapplied;

    const warnings = [];
    if (_Ast < AstMin) warnings.push(`Steel area (${_Ast} mm²) is below minimum required (${AstMin.toFixed(1)} mm²)`);
    if (_Ast > AstMax) warnings.push(`Steel area (${_Ast} mm²) exceeds maximum allowed (${AstMax.toFixed(1)} mm²)`);
    if (Mu < Mapplied) warnings.push(`Moment of resistance (${(Mu/1e6).toFixed(2)} kN·m) < Applied moment (${(Mapplied/1e6).toFixed(2)} kN·m)`);
    if (sectionType === "Over-Reinforced") warnings.push("Over-reinforced section: ductile failure not guaranteed. Redesign recommended.");

    results.warnings = warnings;
    results.steps = steps;
    return results;
  }
};

/**
 * COLUMN CALCULATIONS
 * Reference: IS 456:2000, Clause 25 & 39
 */
const columnCalc = {
  /**
   * Slenderness ratio check
   * Short: le/D ≤ 12 (both axes)
   */
  columnType(le, D, b) {
    const slendD = le / D;
    const slendB = le / b;
    return (slendD <= 12 && slendB <= 12) ? "Short Column" : "Long (Slender) Column";
  },

  /**
   * Load carrying capacity of short axially loaded column
   * Pu = 0.4 * fck * Ac + 0.67 * fy * Asc
   * Ac = Ag - Asc
   */
  loadCapacity(fck, fy, b, D, Asc) {
    const Ag = b * D;
    const Ac = Ag - Asc;
    return 0.4 * fck * Ac + 0.67 * fy * Asc;
  },

  /**
   * Minimum eccentricity check (IS 456 Cl. 25.4)
   * e_min = max(L/500 + D/30, 20mm)
   */
  minEccentricity(L, D) {
    return Math.max(L / 500 + D / 30, 20);
  },

  analyze(inputs) {
    const { b, D, le, Pu, fck, fy, Asc, unitSystem } = inputs;
    const results = {};
    const steps = [];

    let _b = b, _D = D, _le = le, _Pu = Pu, _Asc = Asc;
    if (unitSystem === "kNm") {
      _b = b * 1000; _D = D * 1000; _le = le * 1000;
      _Pu = Pu * 1000;
    }

    // Step 1: Slenderness
    const slendD = _le / _D;
    const slendB = _le / _b;
    const colType = columnCalc.columnType(_le, _D, _b);
    results.colType = colType;
    results.slendD = slendD;
    results.slendB = slendB;
    steps.push({
      label: "Slenderness Ratios",
      formula: `le/D = ${_le}/${_D} = ${slendD.toFixed(2)}; le/b = ${_le}/${_b} = ${slendB.toFixed(2)}`,
      value: `${slendD.toFixed(2)} & ${slendB.toFixed(2)}`,
      unit: "",
      isText: true,
    });
    steps.push({
      label: "Column Classification",
      formula: `le/D ${slendD <= 12 ? "≤" : ">"} 12 → ${colType}`,
      value: colType,
      unit: "",
      isText: true,
    });

    // Step 2: Load capacity
    const Pu_cap = columnCalc.loadCapacity(_fck, _fy, _b, _D, _Asc);
    results.Pu_cap = Pu_cap;
    steps.push({
      label: "Load Carrying Capacity (Pu)",
      formula: `Pu = 0.4×fck×Ac + 0.67×fy×Asc = 0.4×${_fck}×${(_b*_D - _Asc).toFixed(0)} + 0.67×${_fy}×${_Asc}`,
      value: Pu_cap / 1000,
      unit: "kN",
    });

    // Step 3: Minimum eccentricity
    const eMin = columnCalc.minEccentricity(_le, _D);
    results.eMin = eMin;
    steps.push({
      label: "Minimum Eccentricity (e_min)",
      formula: `e_min = max(le/500 + D/30, 20) = max(${(_le/500).toFixed(1)} + ${(_D/30).toFixed(1)}, 20)`,
      value: eMin.toFixed(1),
      unit: "mm",
      isText: true,
    });

    // Step 4: Steel ratio
    const Ag = _b * _D;
    const steelRatio = (_Asc / Ag) * 100;
    results.steelRatio = steelRatio;
    steps.push({
      label: "Steel Ratio (p)",
      formula: `p = Asc/Ag × 100 = ${_Asc}/${Ag} × 100`,
      value: steelRatio.toFixed(2),
      unit: "%",
      isText: true,
    });

    // Safety
    const isSafe = Pu_cap >= _Pu && steelRatio >= 0.8 && steelRatio <= 6.0;
    results.isSafe = isSafe;
    results.safetyRatio = Pu_cap / _Pu;

    const warnings = [];
    if (steelRatio < 0.8) warnings.push(`Steel ratio ${steelRatio.toFixed(2)}% below IS 456 min 0.8%`);
    if (steelRatio > 6.0) warnings.push(`Steel ratio ${steelRatio.toFixed(2)}% exceeds IS 456 max 6%`);
    if (Pu_cap < _Pu) warnings.push(`Design capacity (${(Pu_cap/1000).toFixed(1)} kN) < Applied load (${(_Pu/1000).toFixed(1)} kN)`);
    if (colType.includes("Long")) warnings.push("Long column: Reduction factor must be applied — simplified calc shown.");

    results.warnings = warnings;
    results.steps = steps;
    return results;
  }
};

// Fix reference in columnCalc
const _fck = 0; // placeholder, real values passed via inputs

/**
 * SLAB CALCULATIONS
 * Reference: IS 456:2000, Clause 24
 * One-way slab assumed
 */
const slabCalc = {
  /**
   * Effective depth check
   * d_req = sqrt(Mu / (0.138 × fck × b))  [IS 456 Annex G]
   */
  reqEffectiveDepth(Mu, fck, b) {
    return Math.sqrt(Mu / (0.138 * fck * b));
  },

  /**
   * Required steel area
   * Ast = Mu / (0.87 × fy × (d - 0.42 × xu))
   * Simplified: Ast = (Mu × 10^6) / (0.87 × fy × 0.9 × d) for init estimate
   */
  reqSteelArea(Mu, fy, d) {
    // Using lever arm = 0.9d approximation
    return Mu / (0.87 * fy * 0.9 * d);
  },

  /**
   * Deflection check (IS 456 Cl. 23.2)
   * l/d ratio limit: 20 for simply supported, 26 for continuous
   */
  deflectionCheck(span, d, supportType) {
    const ratio = span / d;
    const limit = supportType === "continuous" ? 26 : 20;
    return { ratio, limit, ok: ratio <= limit };
  },

  analyze(inputs) {
    const { thickness, span, load, fck, fy, Ast, supportType, cover, unitSystem } = inputs;
    const results = {};
    const steps = [];

    let _thickness = thickness, _span = span, _load = load, _Ast = Ast;
    const _fck = fck, _fy = fy;
    if (unitSystem === "kNm") {
      _thickness = thickness * 1000;
      _span = span * 1000;
      _load = load; // kN/m²
    }

    const _d = _thickness - cover - 8; // assuming 8mm bar dia
    results.d = _d;
    steps.push({
      label: "Effective Depth (d)",
      formula: `d = D - cover - φ/2 = ${_thickness} - ${cover} - 8 = ${_d}`,
      value: _d,
      unit: "mm",
    });

    // Self weight (assume 25 kN/m³ × thickness)
    const selfWeight = unitSystem === "kNm"
      ? 25 * (_thickness / 1000)
      : 25e-6 * _thickness; // N/mm²
    const totalLoad = _load + (unitSystem === "kNm" ? selfWeight : 0);

    // Bending Moment (simply supported or continuous)
    const coeff = supportType === "continuous" ? 12 : 8;
    const Mu = unitSystem === "kNm"
      ? (totalLoad * (_span / 1000) * (_span / 1000) / coeff) * 1e6  // N·mm
      : (totalLoad * _span * _span) / coeff;
    results.Mu = Mu;
    steps.push({
      label: "Self Weight",
      formula: `w_self = 25 kN/m³ × ${(_thickness/1000).toFixed(3)} m = ${selfWeight.toFixed(2)} kN/m²`,
      value: selfWeight.toFixed(2),
      unit: "kN/m²",
      isText: true,
    });
    steps.push({
      label: "Applied Bending Moment",
      formula: `Mu = w×L²/${coeff} = ${totalLoad.toFixed(2)} × ${(_span/1000).toFixed(2)}² / ${coeff}`,
      value: (Mu / 1e6).toFixed(3),
      unit: "kN·m/m",
    });

    // Required depth
    const dReq = slabCalc.reqEffectiveDepth(Mu, _fck, 1000); // per meter width
    results.dReq = dReq;
    steps.push({
      label: "Required Effective Depth",
      formula: `d_req = √(Mu / (0.138 × fck × b)) = √(${(Mu/1e6).toFixed(2)}×10⁶ / (0.138 × ${_fck} × 1000))`,
      value: dReq.toFixed(1),
      unit: "mm",
    });

    // Required steel
    const AstReq = slabCalc.reqSteelArea(Mu, _fy, _d);
    results.AstReq = AstReq;
    steps.push({
      label: "Required Steel Area (per m width)",
      formula: `Ast_req = Mu / (0.87 × fy × 0.9 × d) = ${(Mu/1e6).toFixed(2)}×10⁶ / (0.87 × ${_fy} × 0.9 × ${_d})`,
      value: AstReq.toFixed(1),
      unit: "mm²/m",
    });

    // Min steel (IS 456 Cl. 26.5.2.1): 0.12% for Fe415, 0.15% for Fe250
    const minSteelRatio = _fy === 250 ? 0.0015 : 0.0012;
    const AstMin = minSteelRatio * 1000 * _thickness;
    results.AstMin = AstMin;
    steps.push({
      label: "Minimum Steel (IS 456 Cl.26.5.2.1)",
      formula: `Ast_min = ${(minSteelRatio * 100).toFixed(2)}% × b × D = ${(minSteelRatio * 100).toFixed(2)}% × 1000 × ${_thickness}`,
      value: AstMin.toFixed(1),
      unit: "mm²/m",
    });

    // Deflection check
    const defCheck = slabCalc.deflectionCheck(_span, _d, supportType);
    results.defCheck = defCheck;
    steps.push({
      label: "Deflection Check (l/d ratio)",
      formula: `l/d = ${_span}/${_d} = ${defCheck.ratio.toFixed(1)} (limit: ${defCheck.limit})`,
      value: defCheck.ok ? "PASS" : "FAIL",
      unit: "",
      isText: true,
      ok: defCheck.ok,
    });

    const AstProvided = _Ast * 1000 / 150; // rough: bars @ 150mm spacing
    const isSafe = _d >= dReq && _Ast >= Math.max(AstReq, AstMin) && defCheck.ok;
    results.isSafe = isSafe;
    results.safetyRatio = _d / dReq;

    const warnings = [];
    if (_d < dReq) warnings.push(`Effective depth (${_d}mm) < required (${dReq.toFixed(1)}mm). Increase slab thickness.`);
    if (_Ast < AstMin) warnings.push(`Steel provided (${_Ast}mm²) < minimum (${AstMin.toFixed(1)}mm²/m)`);
    if (_Ast < AstReq) warnings.push(`Steel provided (${_Ast}mm²) < required (${AstReq.toFixed(1)}mm²/m)`);
    if (!defCheck.ok) warnings.push(`l/d ratio ${defCheck.ratio.toFixed(1)} exceeds limit ${defCheck.limit}`);

    results.warnings = warnings;
    results.steps = steps;
    return results;
  }
};

// ============================================================
// FORMULA REFERENCE DATA
// ============================================================
const FORMULAS = {
  beam: [
    { name: "Neutral Axis Depth", formula: "xu = (0.87 × fy × Ast) / (0.36 × fck × b)", ref: "IS 456 Eq.G-1" },
    { name: "Limiting NA Ratio", formula: "xu_max/d = 700 / (1100 + 0.87×fy)", ref: "IS 456 Annex G" },
    { name: "Moment of Resistance", formula: "Mu = 0.87 × fy × Ast × (d - 0.42×xu)", ref: "IS 456 Eq.G-1" },
    { name: "UDL Bending Moment", formula: "M = wL² / 8", ref: "Structural Analysis" },
    { name: "Point Load Moment", formula: "M = PL / 4", ref: "Structural Analysis" },
    { name: "Min Steel Area", formula: "Ast_min = 0.85 × b × d / fy", ref: "IS 456 Cl.26.5.1" },
    { name: "Max Steel Area", formula: "Ast_max = 0.04 × b × D", ref: "IS 456 Cl.26.5.1" },
  ],
  column: [
    { name: "Load Capacity (Short Column)", formula: "Pu = 0.4×fck×Ac + 0.67×fy×Asc", ref: "IS 456 Cl.39.3" },
    { name: "Min Eccentricity", formula: "e_min = max(L/500 + D/30, 20 mm)", ref: "IS 456 Cl.25.4" },
    { name: "Short Column Condition", formula: "le/D ≤ 12 AND le/b ≤ 12", ref: "IS 456 Cl.25.1.2" },
    { name: "Steel Ratio Limits", formula: "0.8% ≤ p ≤ 6%", ref: "IS 456 Cl.26.5.3" },
  ],
  slab: [
    { name: "Bending Moment (SS)", formula: "Mu = wL² / 8", ref: "IS 456" },
    { name: "Bending Moment (Cont)", formula: "Mu = wL² / 12", ref: "IS 456 Cl.22.5" },
    { name: "Required Depth", formula: "d = √(Mu / (0.138 × fck × b))", ref: "IS 456 Annex G" },
    { name: "Deflection Check", formula: "l/d ≤ 20 (SS) or 26 (Cont.)", ref: "IS 456 Cl.23.2" },
    { name: "Min Steel (Fe415)", formula: "Ast_min = 0.12% × b × D", ref: "IS 456 Cl.26.5.2.1" },
  ],
};

// ============================================================
// TOOLTIP DATA
// ============================================================
const TOOLTIPS = {
  b: "Width of beam cross-section (mm or m)",
  d: "Effective depth from top of compression face to centroid of tension steel",
  D: "Overall/total depth of the beam section",
  fck: "Characteristic compressive strength of concrete at 28 days (e.g., M20 = 20 N/mm²)",
  fy: "Yield strength of steel (Fe250=250, Fe415=415, Fe500=500 N/mm²)",
  Ast: "Area of tension steel reinforcement in mm²",
  cover: "Clear cover from outer face of beam to nearest edge of reinforcement",
  span: "Clear span length of the beam",
  load: "Intensity of applied load (UDL: kN/m or N/mm, Point: kN or N)",
  le: "Effective length of column (depends on end conditions)",
  Pu: "Factored axial load on column",
  Asc: "Total area of longitudinal steel in column",
  thickness: "Overall thickness of slab",
};

// ============================================================
// DEFAULT INPUT VALUES
// ============================================================
const DEFAULT_INPUTS = {
  beam: {
    b: 230, d: 450, D: 500, fck: 20, fy: 415, Ast: 1200, cover: 25,
    span: 5000, loadType: "udl", load: 20, unitSystem: "Nmm",
  },
  column: {
    b: 300, D: 400, le: 3000, Pu: 800000, fck: 25, fy: 415,
    Asc: 1600, unitSystem: "Nmm",
  },
  slab: {
    thickness: 150, span: 4000, load: 3, fck: 20, fy: 415,
    Ast: 785, cover: 20, supportType: "simply_supported", unitSystem: "kNm",
  },
};

// ============================================================
// REACT COMPONENTS
// ============================================================

function Tooltip({ text, children }) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative inline-flex items-center gap-1">
      {children}
      <span
        className="cursor-help text-amber-400 text-xs font-bold select-none"
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
      >ⓘ</span>
      {show && (
        <span className="absolute z-50 bottom-full left-0 mb-1 w-56 bg-slate-800 text-slate-200 text-xs rounded px-2 py-1.5 shadow-xl border border-slate-600 leading-relaxed pointer-events-none">
          {text}
        </span>
      )}
    </span>
  );
}

function InputField({ label, name, value, onChange, type = "number", options, tooltip, min, step = "any" }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
        <Tooltip text={tooltip || label}>{label}</Tooltip>
      </label>
      {type === "select" ? (
        <select
          name={name}
          value={value}
          onChange={onChange}
          className="bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-400 transition-colors"
        >
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : (
        <input
          type="number"
          name={name}
          value={value}
          onChange={onChange}
          min={min}
          step={step}
          className="bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-400 transition-colors"
        />
      )}
    </div>
  );
}

function BeamInputs({ inputs, onChange }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <InputField label="Width b (mm)" name="b" value={inputs.b} onChange={onChange} tooltip={TOOLTIPS.b} min={50} />
      <InputField label="Eff. Depth d (mm)" name="d" value={inputs.d} onChange={onChange} tooltip={TOOLTIPS.d} min={50} />
      <InputField label="Overall Depth D (mm)" name="D" value={inputs.D} onChange={onChange} tooltip={TOOLTIPS.D} min={50} />
      <InputField label="Cover (mm)" name="cover" value={inputs.cover} onChange={onChange} tooltip={TOOLTIPS.cover} min={15} />
      <InputField label="fck (N/mm²)" name="fck" value={inputs.fck} onChange={onChange} tooltip={TOOLTIPS.fck}
        type="select" options={[{value:15,label:"M15 (15)"},{value:20,label:"M20 (20)"},{value:25,label:"M25 (25)"},{value:30,label:"M30 (30)"},{value:35,label:"M35 (35)"}]} />
      <InputField label="fy (N/mm²)" name="fy" value={inputs.fy} onChange={onChange} tooltip={TOOLTIPS.fy}
        type="select" options={[{value:250,label:"Fe250 (250)"},{value:415,label:"Fe415 (415)"},{value:500,label:"Fe500 (500)"}]} />
      <InputField label="Ast (mm²)" name="Ast" value={inputs.Ast} onChange={onChange} tooltip={TOOLTIPS.Ast} min={0} />
      <InputField label="Span (mm)" name="span" value={inputs.span} onChange={onChange} tooltip={TOOLTIPS.span} min={100} />
      <InputField label="Load Type" name="loadType" value={inputs.loadType} onChange={onChange}
        type="select" options={[{value:"udl",label:"UDL (N/mm)"},{value:"point",label:"Point Load (N)"}]} />
      <InputField label={inputs.loadType === "udl" ? "UDL (N/mm)" : "Point Load (N)"} name="load" value={inputs.load} onChange={onChange} tooltip={TOOLTIPS.load} min={0} />
    </div>
  );
}

function ColumnInputs({ inputs, onChange }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <InputField label="Width b (mm)" name="b" value={inputs.b} onChange={onChange} tooltip={TOOLTIPS.b} min={100} />
      <InputField label="Depth D (mm)" name="D" value={inputs.D} onChange={onChange} tooltip={TOOLTIPS.D} min={100} />
      <InputField label="Eff. Length le (mm)" name="le" value={inputs.le} onChange={onChange} tooltip={TOOLTIPS.le} min={100} />
      <InputField label="Axial Load Pu (N)" name="Pu" value={inputs.Pu} onChange={onChange} tooltip={TOOLTIPS.Pu} min={0} />
      <InputField label="fck (N/mm²)" name="fck" value={inputs.fck} onChange={onChange} tooltip={TOOLTIPS.fck}
        type="select" options={[{value:15,label:"M15"},{value:20,label:"M20"},{value:25,label:"M25"},{value:30,label:"M30"}]} />
      <InputField label="fy (N/mm²)" name="fy" value={inputs.fy} onChange={onChange} tooltip={TOOLTIPS.fy}
        type="select" options={[{value:250,label:"Fe250"},{value:415,label:"Fe415"},{value:500,label:"Fe500"}]} />
      <InputField label="Asc (mm²)" name="Asc" value={inputs.Asc} onChange={onChange} tooltip={TOOLTIPS.Asc} min={0} />
    </div>
  );
}

function SlabInputs({ inputs, onChange }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <InputField label="Thickness D (mm)" name="thickness" value={inputs.thickness} onChange={onChange} tooltip={TOOLTIPS.thickness} min={75} />
      <InputField label="Eff. Span (mm)" name="span" value={inputs.span} onChange={onChange} tooltip={TOOLTIPS.span} min={500} />
      <InputField label="Live Load (kN/m²)" name="load" value={inputs.load} onChange={onChange} tooltip={TOOLTIPS.load} min={0} step="0.1" />
      <InputField label="Cover (mm)" name="cover" value={inputs.cover} onChange={onChange} tooltip={TOOLTIPS.cover} min={15} />
      <InputField label="fck (N/mm²)" name="fck" value={inputs.fck} onChange={onChange} tooltip={TOOLTIPS.fck}
        type="select" options={[{value:15,label:"M15"},{value:20,label:"M20"},{value:25,label:"M25"},{value:30,label:"M30"}]} />
      <InputField label="fy (N/mm²)" name="fy" value={inputs.fy} onChange={onChange} tooltip={TOOLTIPS.fy}
        type="select" options={[{value:250,label:"Fe250"},{value:415,label:"Fe415"},{value:500,label:"Fe500"}]} />
      <InputField label="Ast Provided (mm²/m)" name="Ast" value={inputs.Ast} onChange={onChange} tooltip={TOOLTIPS.Ast} min={0} />
      <InputField label="Support Type" name="supportType" value={inputs.supportType} onChange={onChange}
        type="select" options={[{value:"simply_supported",label:"Simply Supported"},{value:"continuous",label:"Continuous"}]} />
    </div>
  );
}

function ResultStep({ step, index }) {
  const isPass = step.ok === true;
  const isFail = step.ok === false;
  return (
    <div className={`flex items-start gap-3 p-3 rounded-lg border ${isFail ? 'border-red-500/40 bg-red-950/20' : isPass ? 'border-green-500/30 bg-green-950/20' : 'border-slate-700/50 bg-slate-800/30'}`}>
      <div className="flex-shrink-0 w-6 h-6 rounded-full bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-400 text-xs font-bold mt-0.5">
        {index + 1}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-slate-200 mb-0.5">{step.label}</div>
        <div className="text-xs font-mono text-slate-400 bg-slate-900/60 rounded px-2 py-1 mb-1 break-all">{step.formula}</div>
        <div className={`text-sm font-bold ${isFail ? 'text-red-400' : isPass ? 'text-green-400' : 'text-amber-300'}`}>
          {step.isText ? step.value : `= ${typeof step.value === 'number' ? step.value.toFixed(3) : step.value} ${step.unit}`}
        </div>
      </div>
    </div>
  );
}

function SummaryCard({ label, value, unit, highlight }) {
  return (
    <div className={`rounded-xl p-4 border ${highlight ? 'bg-amber-400/10 border-amber-400/40' : 'bg-slate-800/60 border-slate-700/50'}`}>
      <div className="text-xs text-slate-400 uppercase tracking-wider mb-1">{label}</div>
      <div className={`text-xl font-bold font-mono ${highlight ? 'text-amber-300' : 'text-slate-100'}`}>
        {typeof value === 'number' ? value.toFixed(3) : value}
        {unit && <span className="text-sm font-normal text-slate-400 ml-1">{unit}</span>}
      </div>
    </div>
  );
}

function VerdictBanner({ isSafe, safetyRatio, warnings }) {
  return (
    <div className={`rounded-2xl p-6 border-2 ${isSafe ? 'bg-green-950/40 border-green-500/50' : 'bg-red-950/40 border-red-500/50'}`}>
      <div className="flex items-center gap-4">
        <div className={`text-5xl font-black tracking-tighter ${isSafe ? 'text-green-400' : 'text-red-400'}`}>
          {isSafe ? '✓' : '✗'}
        </div>
        <div>
          <div className={`text-2xl font-black tracking-wide ${isSafe ? 'text-green-400' : 'text-red-400'}`}>
            {isSafe ? 'DESIGN IS SAFE' : 'DESIGN UNSAFE'}
          </div>
          <div className="text-slate-400 text-sm mt-0.5">
            Safety Ratio: <span className={`font-bold ${safetyRatio >= 1 ? 'text-green-400' : 'text-red-400'}`}>{safetyRatio?.toFixed(3)}</span>
            <span className="text-slate-500"> (≥ 1.0 required)</span>
          </div>
        </div>
      </div>
      {warnings.length > 0 && (
        <div className="mt-4 space-y-2">
          {warnings.map((w, i) => (
            <div key={i} className="flex items-start gap-2 text-sm text-amber-300 bg-amber-400/10 rounded-lg px-3 py-2">
              <span className="text-amber-400 mt-0.5">⚠</span> {w}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function FormulasPanel({ element }) {
  const formulas = FORMULAS[element] || [];
  return (
    <div className="rounded-xl bg-slate-800/40 border border-slate-700/50 p-4">
      <h3 className="text-sm font-bold text-amber-400 uppercase tracking-wider mb-3">Reference Formulas</h3>
      <div className="space-y-2">
        {formulas.map((f, i) => (
          <div key={i} className="border border-slate-700/40 rounded-lg p-3">
            <div className="text-xs font-semibold text-slate-300 mb-1">{f.name}</div>
            <div className="font-mono text-sm text-amber-200 bg-slate-900/60 rounded px-2 py-1 mb-1">{f.formula}</div>
            <div className="text-xs text-slate-500">{f.ref}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// ★ GRAPH DATA GENERATORS — Real-time, derived from calc engine
// These functions sweep a parameter range and return {x, y} arrays
// for plotting. They reuse the same beamCalc / slabCalc logic.
// ============================================================

/**
 * Graph 1 — Moment of Resistance vs Neutral Axis Depth
 * Sweeps Ast from Ast_min to Ast_max, computes xu and Mu for each.
 * Current Ast is highlighted as the active point.
 * @returns { curve: [{x,y}], safeZone, currentPoint, xuMaxLine }
 */
function genMRvsXuData(inp) {
  const { b, d, D, fck, fy, Ast } = inp;
  if (!b || !d || !fck || !fy) return null;

  const xuMaxRatio = beamCalc.limitingNAXRatio(fy);
  const xuMax = xuMaxRatio * d;
  const AstMin = beamCalc.minSteelArea(b, d, fy);
  const AstMax = beamCalc.maxSteelArea(b, D);

  // Generate 60 evenly-spaced Ast values from near-zero to AstMax*1.2
  const steps = 60;
  const AstRange = AstMax * 1.2;
  const curve = [];
  for (let i = 1; i <= steps; i++) {
    const ast = (i / steps) * AstRange;
    const xu = beamCalc.neutralAxis(fy, ast, fck, b);
    const xuClamped = Math.min(xu, xuMax); // cap for over-reinforced
    const mu = beamCalc.momentOfResistance(fy, ast, d, xuClamped) / 1e6; // kN·m
    curve.push({ x: xu, y: mu, ast });
  }

  // Current point
  const xuCurrent = beamCalc.neutralAxis(fy, Ast, fck, b);
  const muCurrent = beamCalc.momentOfResistance(fy, Ast, d, Math.min(xuCurrent, xuMax)) / 1e6;

  return {
    curve,
    currentPoint: { x: xuCurrent, y: muCurrent },
    xuMaxLine: xuMax,   // vertical line = balanced section boundary
    xuMin: AstMin > 0 ? beamCalc.neutralAxis(fy, AstMin, fck, b) : 0,
    muLim: beamCalc.limitingMomentOfResistance(fck, b, d, xuMaxRatio) / 1e6,
  };
}

/**
 * Graph 2 — Applied Bending Moment vs Span Length
 * Sweeps span from 1000 mm to span*2, plots applied BM.
 * Overlays the constant Moment of Resistance as a horizontal line.
 * Safe zone = below MR line; unsafe = above.
 * @returns { bmCurve: [{x,y}], mrLine, currentPoint }
 */
function genBMvsSpanData(inp) {
  const { b, d, D, fck, fy, Ast, span, loadType, load } = inp;
  if (!span || !load || !d) return null;

  const xuMaxRatio = beamCalc.limitingNAXRatio(fy);
  const xuMax = xuMaxRatio * d;
  const xu = beamCalc.neutralAxis(fy, Ast, fck, b);
  const muResist = beamCalc.momentOfResistance(fy, Ast, d, Math.min(xu, xuMax)) / 1e6;

  const maxSpan = Math.max(span * 2, 10000);
  const steps = 60;
  const bmCurve = [];
  for (let i = 1; i <= steps; i++) {
    const s = (i / steps) * maxSpan;
    const bm = beamCalc.maxBendingMoment(loadType, load, s) / 1e6;
    bmCurve.push({ x: s, y: bm });
  }

  const currentBM = beamCalc.maxBendingMoment(loadType, load, span) / 1e6;

  return {
    bmCurve,
    mrLine: muResist,     // horizontal constant line
    currentPoint: { x: span, y: currentBM },
    maxSpan,
  };
}

/**
 * Graph 3 — Steel Area vs Moment Capacity
 * Shows how Moment of Resistance grows with Ast.
 * Marks the provided Ast and required Ast for the applied moment.
 */
function genAstVsMuData(inp) {
  const { b, d, D, fck, fy, Ast, span, loadType, load } = inp;
  if (!b || !d) return null;

  const xuMaxRatio = beamCalc.limitingNAXRatio(fy);
  const xuMax = xuMaxRatio * d;
  const AstMax = beamCalc.maxSteelArea(b, D);
  const steps = 60;
  const curve = [];
  for (let i = 1; i <= steps; i++) {
    const ast = (i / steps) * AstMax * 1.1;
    const xu = Math.min(beamCalc.neutralAxis(fy, ast, fck, b), xuMax);
    const mu = beamCalc.momentOfResistance(fy, ast, d, xu) / 1e6;
    curve.push({ x: ast, y: mu });
  }

  const xuCurrent = Math.min(beamCalc.neutralAxis(fy, Ast, fck, b), xuMax);
  const muCurrent = beamCalc.momentOfResistance(fy, Ast, d, xuCurrent) / 1e6;
  const appliedMu = beamCalc.maxBendingMoment(loadType, load, span) / 1e6;

  return { curve, currentPoint: { x: Ast, y: muCurrent }, appliedMuLine: appliedMu };
}

// Column: Pu capacity vs Asc (steel area)
function genColumnPuVsAscData(inp) {
  const { b, D, fck, fy, Asc, Pu } = inp;
  if (!b || !D) return null;
  const Ag = b * D;
  const AscMax = 0.06 * Ag;
  const steps = 50;
  const curve = [];
  for (let i = 0; i <= steps; i++) {
    const asc = (i / steps) * AscMax;
    const Ac = Ag - asc;
    const pu = (0.4 * fck * Ac + 0.67 * fy * asc) / 1000; // kN
    curve.push({ x: asc, y: pu });
  }
  const puCurrent = (0.4 * fck * (Ag - Asc) + 0.67 * fy * Asc) / 1000;
  return { curve, currentPoint: { x: Asc, y: puCurrent }, appliedPuLine: Pu / 1000 };
}

// Slab: Effective Depth requirement vs Span
function genSlabDepthVsSpanData(inp) {
  const { thickness, span, load, fck, fy, cover, supportType } = inp;
  if (!span || !fck) return null;
  const d = thickness - cover - 8;
  const maxSpan = Math.max(span * 2, 6000);
  const steps = 50;
  const curve = [];
  for (let i = 1; i <= steps; i++) {
    const s = (i / steps) * maxSpan;
    const selfW = 25 * (thickness / 1000);
    const totalW = load + selfW;
    const coeff = supportType === "continuous" ? 12 : 8;
    const Mu = (totalW * (s / 1000) * (s / 1000) / coeff) * 1e6;
    const dReq = slabCalc.reqEffectiveDepth(Mu, fck, 1000);
    curve.push({ x: s, y: dReq });
  }
  return { curve, currentPoint: { x: span, y: d }, dProvided: d };
}

// ============================================================
// ★ SVG CHART PRIMITIVES
// Pure SVG, zero dependencies. Handles scaling, axes, labels.
// ============================================================

/**
 * Maps data values to SVG pixel coordinates.
 * Returns helper fns: sx(dataX) → pixelX, sy(dataY) → pixelY
 */
function useScale(data, width, height, padding = 48) {
  const allX = data.map(p => p.x);
  const allY = data.map(p => p.y);
  const minX = Math.min(...allX);
  const maxX = Math.max(...allX);
  const minY = 0;
  const maxY = Math.max(...allY) * 1.1;
  const rangeX = maxX - minX || 1;
  const rangeY = maxY - minY || 1;
  const sx = x => padding + ((x - minX) / rangeX) * (width - padding * 2);
  const sy = y => height - padding - ((y - minY) / rangeY) * (height - padding * 2);
  return { sx, sy, minX, maxX, minY, maxY };
}

/** Generates a smooth SVG path string from [{x,y}] pixel points */
function polyPath(points) {
  if (points.length < 2) return "";
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

/**
 * ══════════════════════════════════════════════════════════════
 * ★ INTERACTIVE SVG CHART — Draggable Design Point
 * ══════════════════════════════════════════════════════════════
 *
 * How dragging works:
 *   1. User grabs the glowing dot (the "current design point")
 *   2. On mousemove / touchmove, we convert pixel coords → data
 *      coords using the inverse of sx/sy (the unscale functions)
 *   3. The new raw data-X is passed to onDrag(newXValue)
 *   4. GraphPanel maps that X value back to the relevant input
 *      field and calls setInputs() — updating the whole app.
 *
 * Props:
 *   onDrag(newXValue)  — called continuously while dragging
 *   dragAxis           — "x" only (we always drag horizontally
 *                        along the curve; Y follows the curve)
 *   xMin / xMax        — clamp bounds for dragging
 */
function SVGChart({
  data, width = 460, height = 270, xLabel, yLabel,
  currentPoint, verticalLines = [], horizontalLines = [],
  safeBelow = true, accentColor = "#f59e0b", darkMode = true,
  onDrag = null,          // ★ callback: (newXDataValue) => void
  xMin = null,            // ★ clamp drag left bound
  xMax = null,            // ★ clamp drag right bound
}) {
  const PAD = 52;
  const svgRef = useRef(null);
  const dragging = useRef(false);

  const { sx, sy, minX, maxX, minY, maxY } = useScale(data, width, height, PAD);

  // Inverse scale: pixel → data value
  const unscaleX = px => minX + ((px - PAD) / (width - PAD * 2)) * (maxX - minX);

  // Pixel curve
  const pixelCurve = data.map(p => ({ x: sx(p.x), y: sy(p.y) }));
  const pathD = polyPath(pixelCurve);

  const bg       = darkMode ? "#0f172a" : "#f8fafc";
  const gridCol  = darkMode ? "#1e293b" : "#e2e8f0";
  const textCol  = darkMode ? "#94a3b8" : "#64748b";
  const axisCol  = darkMode ? "#334155" : "#cbd5e1";

  // ── Drag event helpers ──────────────────────────────────────
  const getSVGX = (e) => {
    const rect = svgRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    // scale client pixels → SVG viewBox pixels
    const scaleRatio = width / rect.width;
    return (clientX - rect.left) * scaleRatio;
  };

  const handleDragMove = useCallback((e) => {
    if (!dragging.current || !onDrag) return;
    e.preventDefault();
    const rawX = getSVGX(e);
    // Clamp to plot area
    const clampedPx = Math.max(PAD, Math.min(width - PAD, rawX));
    let newXVal = unscaleX(clampedPx);
    // Apply user-defined bounds
    if (xMin !== null) newXVal = Math.max(xMin, newXVal);
    if (xMax !== null) newXVal = Math.min(xMax, newXVal);
    onDrag(newXVal);
  }, [onDrag, xMin, xMax, minX, maxX, width]);

  const handleDragEnd = useCallback(() => { dragging.current = false; }, []);

  // Attach global listeners so drag works even when mouse leaves SVG
  const startDrag = useCallback((e) => {
    if (!onDrag) return;
    dragging.current = true;
    e.preventDefault();
    window.addEventListener('mousemove', handleDragMove, { passive: false });
    window.addEventListener('mouseup',   handleDragEnd);
    window.addEventListener('touchmove', handleDragMove, { passive: false });
    window.addEventListener('touchend',  handleDragEnd);
    // Clean up on end
    const cleanup = () => {
      dragging.current = false;
      window.removeEventListener('mousemove', handleDragMove);
      window.removeEventListener('mouseup',   handleDragEnd);
      window.removeEventListener('touchmove', handleDragMove);
      window.removeEventListener('touchend',  handleDragEnd);
      window.removeEventListener('mouseup', cleanup);
      window.removeEventListener('touchend', cleanup);
    };
    window.addEventListener('mouseup',  cleanup);
    window.addEventListener('touchend', cleanup);
  }, [handleDragMove, handleDragEnd, onDrag]);

  // Also handle click anywhere on the plot area → jump point there
  const handlePlotClick = useCallback((e) => {
    if (!onDrag) return;
    const rawX = getSVGX(e);
    if (rawX < PAD || rawX > width - PAD) return;
    let newXVal = unscaleX(rawX);
    if (xMin !== null) newXVal = Math.max(xMin, newXVal);
    if (xMax !== null) newXVal = Math.min(xMax, newXVal);
    onDrag(newXVal);
  }, [onDrag, xMin, xMax, minX, maxX, width]);

  return (
    <svg
      ref={svgRef}
      width={width} height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ borderRadius: 12, background: bg, transition: "background 0.3s",
               cursor: onDrag ? "crosshair" : "default", touchAction: "none",
               display: "block", maxWidth: "100%" }}
      onClick={handlePlotClick}
    >
      {/* ── Grid lines ── */}
      {Array.from({ length: 6 }).map((_, i) => {
        const yVal = minY + (i / 5) * (maxY - minY);
        const yPx  = sy(yVal);
        return (
          <g key={`yg${i}`}>
            <line x1={PAD} y1={yPx} x2={width - PAD} y2={yPx} stroke={gridCol} strokeWidth="1" />
            <text x={PAD - 6} y={yPx + 4} textAnchor="end" fontSize="9" fill={textCol}>
              {yVal > 999 ? (yVal/1000).toFixed(1)+"k" : yVal.toFixed(yVal < 10 ? 1 : 0)}
            </text>
          </g>
        );
      })}
      {Array.from({ length: 6 }).map((_, i) => {
        const xVal = minX + (i / 5) * (maxX - minX);
        const xPx  = sx(xVal);
        return (
          <g key={`xg${i}`}>
            <line x1={xPx} y1={PAD} x2={xPx} y2={height - PAD} stroke={gridCol} strokeWidth="1" />
            <text x={xPx} y={height - PAD + 14} textAnchor="middle" fontSize="9" fill={textCol}>
              {xVal > 999 ? (xVal/1000).toFixed(1)+"k" : xVal.toFixed(0)}
            </text>
          </g>
        );
      })}

      {/* ── Horizontal reference lines ── */}
      {horizontalLines.map((hl, i) => {
        const yPx = sy(hl.value);
        if (yPx < PAD || yPx > height - PAD) return null;
        return (
          <g key={`hl${i}`}>
            {safeBelow
              ? <rect x={PAD} y={yPx} width={width-PAD*2} height={height-PAD-yPx} fill="rgba(34,197,94,0.07)" />
              : <rect x={PAD} y={PAD}  width={width-PAD*2} height={yPx-PAD}       fill="rgba(34,197,94,0.07)" />
            }
            <line x1={PAD} y1={yPx} x2={width-PAD} y2={yPx}
              stroke={hl.color||"#22c55e"} strokeWidth="1.5" strokeDasharray="5,3" />
            <text x={width-PAD-4} y={yPx-4} textAnchor="end" fontSize="9"
              fill={hl.color||"#22c55e"} fontWeight="600">{hl.label}</text>
          </g>
        );
      })}

      {/* ── Vertical reference lines ── */}
      {verticalLines.map((vl, i) => {
        const xPx = sx(vl.value);
        if (xPx < PAD || xPx > width - PAD) return null;
        return (
          <g key={`vl${i}`}>
            <rect x={PAD}  y={PAD} width={xPx-PAD}           height={height-PAD*2} fill="rgba(34,197,94,0.06)" />
            <rect x={xPx}  y={PAD} width={width-PAD-xPx}     height={height-PAD*2} fill="rgba(239,68,68,0.06)" />
            <line x1={xPx} y1={PAD} x2={xPx} y2={height-PAD}
              stroke={vl.color||"#f87171"} strokeWidth="1.5" strokeDasharray="5,3" />
            <text x={xPx+4} y={PAD+10} fontSize="9" fill={vl.color||"#f87171"} fontWeight="600">
              {vl.label}
            </text>
          </g>
        );
      })}

      {/* ── Main curve ── */}
      <path d={pathD} fill="none" stroke={accentColor} strokeWidth="2.5" strokeLinecap="round"
        style={{ filter:`drop-shadow(0 0 4px ${accentColor}60)` }} />

      {/* ── Draggable current point ── */}
      {currentPoint && (() => {
        const cpx = sx(currentPoint.x);
        const cpy = sy(currentPoint.y);
        const inB = cpx >= PAD && cpx <= width-PAD && cpy >= PAD && cpy <= height-PAD;
        if (!inB) return null;

        // Tooltip box: flip to left side if too close to right edge
        const tipW = 106, tipH = 32, tipPad = 10;
        const tipX = (cpx + tipPad + tipW > width - PAD) ? cpx - tipW - tipPad : cpx + tipPad;
        const tipY = cpy - tipH / 2;

        return (
          <g>
            {/* Crosshair */}
            <line x1={cpx} y1={PAD}      x2={cpx}      y2={height-PAD}
              stroke={accentColor} strokeWidth="1" strokeDasharray="3,3" opacity="0.4" />
            <line x1={PAD} y1={cpy}      x2={width-PAD} y2={cpy}
              stroke={accentColor} strokeWidth="1" strokeDasharray="3,3" opacity="0.4" />

            {/* Outer pulse ring */}
            <circle cx={cpx} cy={cpy} r="13" fill={accentColor} opacity="0.12" />
            <circle cx={cpx} cy={cpy} r="9"  fill={accentColor} opacity="0.18" />

            {/* ★ Draggable hit area — large invisible circle for easy grab */}
            <circle
              cx={cpx} cy={cpy} r="14"
              fill="transparent"
              style={{ cursor: onDrag ? "grab" : "default" }}
              onMouseDown={startDrag}
              onTouchStart={startDrag}
            />

            {/* Inner dot */}
            <circle cx={cpx} cy={cpy} r="5"
              fill={accentColor} stroke={darkMode?"#0f172a":"#fff"} strokeWidth="2.5"
              style={{ pointerEvents:"none" }} />

            {/* Drag handle icon — two horizontal arrows */}
            {onDrag && (
              <text x={cpx} y={cpy-16} textAnchor="middle" fontSize="10"
                fill={accentColor} opacity="0.8" style={{pointerEvents:"none"}}>
                ⟷
              </text>
            )}

            {/* Floating tooltip */}
            <rect x={tipX} y={tipY} width={tipW} height={tipH} rx="6"
              fill={darkMode?"#1e293b":"#fff"}
              stroke={accentColor} strokeWidth="1.2" opacity="0.97"
              style={{pointerEvents:"none"}} />
            <text x={tipX + tipW/2} y={tipY + 11} textAnchor="middle"
              fontSize="8.5" fill={textCol} fontWeight="500" style={{pointerEvents:"none"}}>
              x = {currentPoint.x.toFixed(1)}  |  y = {currentPoint.y.toFixed(2)}
            </text>
            <text x={tipX + tipW/2} y={tipY + 23} textAnchor="middle"
              fontSize="8" fill={onDrag ? accentColor : textCol} fontWeight="700"
              style={{pointerEvents:"none"}}>
              {onDrag ? "drag or click to change" : "current design point"}
            </text>
          </g>
        );
      })()}

      {/* ── Axes ── */}
      <line x1={PAD} y1={PAD}        x2={PAD}       y2={height-PAD} stroke={axisCol} strokeWidth="1.5" />
      <line x1={PAD} y1={height-PAD} x2={width-PAD} y2={height-PAD} stroke={axisCol} strokeWidth="1.5" />

      {/* ── Axis labels ── */}
      <text x={width/2} y={height-4} textAnchor="middle" fontSize="10" fill={textCol} fontWeight="600">
        {xLabel}
      </text>
      <text x={12} y={height/2} textAnchor="middle" fontSize="10" fill={textCol} fontWeight="600"
        transform={`rotate(-90,12,${height/2})`}>
        {yLabel}
      </text>
    </svg>
  );
}

/**
 * ══════════════════════════════════════════════════════════════
 * ★ GRAPH PANEL — renders all charts and wires drag → setInputs
 * ══════════════════════════════════════════════════════════════
 *
 * onInputChange(element, fieldName, newValue) — same signature
 * the text inputs use, so dragging a graph point is identical
 * in effect to typing a new number in the input panel.
 *
 * Drag mapping per graph:
 *   Beam / MR vs xu      → dragging X changes Ast
 *                          (because xu is determined by Ast)
 *   Beam / BM vs Span    → dragging X changes span
 *   Beam / Ast vs MR     → dragging X changes Ast
 *   Column / Pu vs Asc   → dragging X changes Asc
 *   Slab / d req vs Span → dragging X changes span
 */
function GraphPanel({ element, inputs, darkMode, onInputChange }) {
  const inp = inputs[element];
  const accentColors = { beam:"#f59e0b", column:"#60a5fa", slab:"#34d399" };
  const accent = accentColors[element] || "#f59e0b";

  // ── Memoised graph data (recomputes on every input change) ──
  const mrXuData   = useMemo(() => element==="beam"   ? genMRvsXuData(inp)          : null, [element, inp]);
  const bmSpanData = useMemo(() => element==="beam"   ? genBMvsSpanData(inp)         : null, [element, inp]);
  const astMuData  = useMemo(() => element==="beam"   ? genAstVsMuData(inp)          : null, [element, inp]);
  const colData    = useMemo(() => element==="column" ? genColumnPuVsAscData(inp)    : null, [element, inp]);
  const slabData   = useMemo(() => element==="slab"   ? genSlabDepthVsSpanData(inp)  : null, [element, inp]);

  // ── Drag → input conversion helpers ────────────────────────

  /**
   * Graph: MR vs xu (X-axis = neutral axis depth xu)
   * Inverse: from xu → find the Ast that produces that xu
   *   xu = (0.87 * fy * Ast) / (0.36 * fck * b)
   *   ∴ Ast = (xu * 0.36 * fck * b) / (0.87 * fy)
   */
  const dragMRvsXu = useCallback((newXu) => {
    const { b, fck, fy, D } = inp;
    const AstNew = Math.round((newXu * 0.36 * fck * b) / (0.87 * fy));
    const AstMax = beamCalc.maxSteelArea(b, D);
    const AstMin = 50; // practical lower bound
    onInputChange("beam", "Ast", Math.max(AstMin, Math.min(AstMax * 1.2, AstNew)));
  }, [inp, onInputChange]);

  /**
   * Graph: BM vs Span (X-axis = span in mm)
   * Inverse: direct — new X value IS the new span
   */
  const dragBMvsSpan = useCallback((newSpan) => {
    onInputChange("beam", "span", Math.round(Math.max(500, newSpan)));
  }, [onInputChange]);

  /**
   * Graph: Ast vs MR (X-axis = Ast in mm²)
   * Inverse: direct — new X value IS the new Ast
   */
  const dragAstVsMu = useCallback((newAst) => {
    const AstMax = beamCalc.maxSteelArea(inp.b, inp.D);
    onInputChange("beam", "Ast", Math.round(Math.max(50, Math.min(AstMax * 1.1, newAst))));
  }, [inp, onInputChange]);

  /**
   * Column: Pu vs Asc (X-axis = Asc)
   * Inverse: direct
   */
  const dragColAsc = useCallback((newAsc) => {
    const AscMax = 0.06 * inp.b * inp.D;
    onInputChange("column", "Asc", Math.round(Math.max(100, Math.min(AscMax, newAsc))));
  }, [inp, onInputChange]);

  /**
   * Slab: d_req vs Span (X-axis = span)
   * Inverse: direct
   */
  const dragSlabSpan = useCallback((newSpan) => {
    onInputChange("slab", "span", Math.round(Math.max(500, newSpan)));
  }, [onInputChange]);

  // ── Live drag feedback toast ────────────────────────────────
  const [dragToast, setDragToast] = useState(null);
  const toastTimer = useRef(null);

  const wrapDrag = useCallback((fn, label) => (val) => {
    fn(val);
    clearTimeout(toastTimer.current);
    setDragToast(`${label} → ${val.toFixed(1)}`);
    toastTimer.current = setTimeout(() => setDragToast(null), 1200);
  }, []);

  const panelBg  = darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-gray-200";
  const titleCol = darkMode ? "text-slate-400" : "text-slate-600";

  const ChartWrapper = ({ title, subtitle, draggable, children }) => (
    <div className={`rounded-2xl border p-4 space-y-2 ${panelBg}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className={`text-xs font-black uppercase tracking-widest ${titleCol}`}>{title}</div>
          {subtitle && <div className="text-xs text-slate-500 mt-0.5">{subtitle}</div>}
        </div>
        {draggable && (
          <span className="flex-shrink-0 text-xs px-2 py-0.5 rounded-full font-bold"
            style={{ background: accent+"22", color: accent, border:`1px solid ${accent}55` }}>
            ⟷ draggable
          </span>
        )}
      </div>
      <div className="overflow-x-auto">{children}</div>
      {/* Legend */}
      <div className="flex flex-wrap gap-3 pt-1">
        {[
          { color: accent,    label: "Design Curve" },
          { color: "#22c55e", label: "Safe Zone / Limit" },
          { color: "#f87171", label: "Unsafe / Over-limit", dashed: true },
        ].map((l,i) => (
          <div key={i} className="flex items-center gap-1.5">
            <div className={`w-4 h-0.5 rounded ${l.dashed?"opacity-60":""}`}
              style={{ background: l.color, borderTop: l.dashed?"2px dashed":"none" }}></div>
            <span className="text-xs text-slate-500">{l.label}</span>
          </div>
        ))}
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded-full border-2" style={{ borderColor:accent, background:accent+"33" }}></div>
          <span className="text-xs text-slate-500">Current point (drag me)</span>
        </div>
      </div>
    </div>
  );

  // Compute safe drag bounds per chart
  const beamAstMax = inp && inp.b && inp.D ? beamCalc.maxSteelArea(inp.b, inp.D) : 10000;
  const colAscMax  = inp && inp.b && inp.D ? 0.06 * inp.b * inp.D : 10000;

  return (
    <div className="space-y-4 relative">
      {/* Header */}
      <div className="flex items-center gap-2 mb-2">
        <div className="w-1 h-5 rounded-full" style={{ background: accent }}></div>
        <h2 className={`text-sm font-black uppercase tracking-widest ${titleCol}`}>Live Design Graphs</h2>
        <span className="text-xs text-slate-600 ml-1">— drag the glowing dot to change inputs instantly</span>
      </div>

      {/* Drag toast notification */}
      {dragToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-xs font-bold shadow-2xl pointer-events-none"
          style={{ background: accent, color: "#0f172a", opacity: 0.95 }}>
          ✦ {dragToast}
        </div>
      )}

      {/* ══ BEAM GRAPHS ══ */}
      {element === "beam" && <>
        {mrXuData && (
          <ChartWrapper
            title="Moment of Resistance vs Neutral Axis Depth"
            subtitle="Drag the point left/right to change Steel Area (Ast) — watch inputs update"
            draggable
          >
            <SVGChart
              data={mrXuData.curve}
              xLabel="Neutral Axis Depth xu (mm)"
              yLabel="MR (kN·m)"
              currentPoint={mrXuData.currentPoint}
              verticalLines={[{ value:mrXuData.xuMaxLine, label:"xu_max (Balanced)", color:"#f87171" }]}
              accentColor={accent} darkMode={darkMode}
              onDrag={wrapDrag(dragMRvsXu, "Ast")}
              xMin={5}
              xMax={mrXuData.xuMaxLine * 1.5}
            />
          </ChartWrapper>
        )}

        {bmSpanData && (
          <ChartWrapper
            title="Bending Moment vs Span Length"
            subtitle="Drag to change Span — safe zone is below the MR (capacity) line"
            draggable
          >
            <SVGChart
              data={bmSpanData.bmCurve}
              xLabel="Span (mm)"
              yLabel="BM (kN·m)"
              currentPoint={bmSpanData.currentPoint}
              horizontalLines={[{ value:bmSpanData.mrLine, label:"MR capacity", color:"#22c55e" }]}
              safeBelow={true}
              accentColor={accent} darkMode={darkMode}
              onDrag={wrapDrag(dragBMvsSpan, "Span")}
              xMin={500}
              xMax={bmSpanData.maxSpan}
            />
          </ChartWrapper>
        )}

        {astMuData && (
          <ChartWrapper
            title="Steel Area (Ast) vs Moment Capacity"
            subtitle="Drag to change Ast — red line = applied BM that must be met"
            draggable
          >
            <SVGChart
              data={astMuData.curve}
              xLabel="Steel Area Ast (mm²)"
              yLabel="MR (kN·m)"
              currentPoint={astMuData.currentPoint}
              horizontalLines={[{ value:astMuData.appliedMuLine, label:"Applied BM", color:"#f87171" }]}
              safeBelow={false}
              accentColor={accent} darkMode={darkMode}
              onDrag={wrapDrag(dragAstVsMu, "Ast")}
              xMin={50}
              xMax={beamAstMax * 1.1}
            />
          </ChartWrapper>
        )}
      </>}

      {/* ══ COLUMN GRAPH ══ */}
      {element === "column" && colData && (
        <ChartWrapper
          title="Load Capacity vs Steel Area (Asc)"
          subtitle="Drag to change column steel — must stay above red applied load line"
          draggable
        >
          <SVGChart
            data={colData.curve}
            xLabel="Steel Area Asc (mm²)"
            yLabel="Pu capacity (kN)"
            currentPoint={colData.currentPoint}
            horizontalLines={[{ value:colData.appliedPuLine, label:"Applied Pu", color:"#f87171" }]}
            safeBelow={false}
            accentColor={accent} darkMode={darkMode}
            onDrag={wrapDrag(dragColAsc, "Asc")}
            xMin={100}
            xMax={colAscMax}
          />
        </ChartWrapper>
      )}

      {/* ══ SLAB GRAPH ══ */}
      {element === "slab" && slabData && (
        <ChartWrapper
          title="Required Effective Depth vs Span"
          subtitle="Drag to change Span — green line = provided depth, must stay above the curve"
          draggable
        >
          <SVGChart
            data={slabData.curve}
            xLabel="Span (mm)"
            yLabel="Effective Depth d (mm)"
            currentPoint={slabData.currentPoint}
            horizontalLines={[{ value:slabData.dProvided, label:"d provided", color:"#22c55e" }]}
            safeBelow={false}
            accentColor={accent} darkMode={darkMode}
            onDrag={wrapDrag(dragSlabSpan, "Span")}
            xMin={500}
            xMax={slabData.curve[slabData.curve.length-1]?.x || 10000}
          />
        </ChartWrapper>
      )}
    </div>
  );
}

// ============================================================
// PRINT / PDF EXPORT
// ============================================================
function exportPDF(element, inputs, results) {
  const printWindow = window.open('', '_blank');
  const steps = results.steps || [];
  const warnings = results.warnings || [];
  const html = `
<!DOCTYPE html>
<html>
<head>
<title>RCC Design Report - ${element.toUpperCase()}</title>
<style>
  body { font-family: 'Courier New', monospace; max-width: 800px; margin: 0 auto; padding: 30px; color: #1a1a1a; }
  h1 { border-bottom: 3px solid #d97706; padding-bottom: 10px; }
  h2 { color: #d97706; margin-top: 24px; }
  .step { border: 1px solid #ddd; border-radius: 6px; padding: 12px; margin: 8px 0; }
  .formula { background: #f5f5f5; padding: 6px 10px; border-radius: 4px; font-size: 13px; margin: 4px 0; }
  .result { font-weight: bold; color: #1a6b1a; }
  .verdict-safe { background: #e8f5e9; border: 2px solid #4caf50; padding: 16px; border-radius: 8px; font-size: 18px; font-weight: bold; color: #2e7d32; }
  .verdict-unsafe { background: #ffebee; border: 2px solid #f44336; padding: 16px; border-radius: 8px; font-size: 18px; font-weight: bold; color: #c62828; }
  .warning { background: #fff8e1; padding: 8px 12px; border-left: 4px solid #ff8f00; margin: 4px 0; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; }
  th { background: #d97706; color: white; padding: 8px; }
  td { border: 1px solid #ddd; padding: 8px; }
  @media print { body { padding: 10px; } }
</style>
</head>
<body>
<h1>RCC Structural Design Calculator</h1>
<p>Element Type: <strong>${element.toUpperCase()}</strong> | Date: ${new Date().toLocaleDateString()} | Reference: IS 456:2000</p>
<h2>Input Parameters</h2>
<table>
${Object.entries(inputs).map(([k, v]) => `<tr><td><b>${k}</b></td><td>${v}</td></tr>`).join('')}
</table>
<h2>Step-by-Step Calculations</h2>
${steps.map((s, i) => `
<div class="step">
<b>Step ${i+1}: ${s.label}</b><br>
<div class="formula">${s.formula}</div>
<div class="result">= ${s.isText ? s.value : (typeof s.value === 'number' ? s.value.toFixed(3) : s.value)} ${s.unit || ''}</div>
</div>`).join('')}
<h2>Design Verdict</h2>
<div class="${results.isSafe ? 'verdict-safe' : 'verdict-unsafe'}">
${results.isSafe ? '✓ DESIGN IS SAFE' : '✗ DESIGN IS NOT SAFE'}
— Safety Ratio: ${results.safetyRatio?.toFixed(3)}
</div>
${warnings.length > 0 ? `<h2>Warnings</h2>${warnings.map(w => `<div class="warning">⚠ ${w}</div>`).join('')}` : ''}
<br><hr>
<p style="font-size:11px; color:#666;">Generated by RCC Structural Design Calculator — For academic purposes only. Not for actual construction.</p>
</body>
</html>`;
  printWindow.document.write(html);
  printWindow.document.close();
  setTimeout(() => printWindow.print(), 500);
}

// ============================================================
// MAIN APP
// ============================================================
export default function App() {
  const [element, setElement] = useState("beam");
  const [inputs, setInputs] = useState({ ...DEFAULT_INPUTS });
  const [results, setResults] = useState(null);
  const [showFormulas, setShowFormulas] = useState(false);
  const [showGraphs, setShowGraphs] = useState(false);   // ★ new: toggle graph panel
  const [darkMode, setDarkMode] = useState(true);
  const [activeTab, setActiveTab] = useState("inputs");
  const [hasCalculated, setHasCalculated] = useState(false);

  const handleInputChange = useCallback((e) => {
    const { name, value } = e.target;
    setInputs(prev => ({
      ...prev,
      [element]: {
        ...prev[element],
        [name]: isNaN(value) ? value : (value === "" ? "" : Number(value)),
      }
    }));
    setHasCalculated(false);
  }, [element]);

  const handleCalculate = useCallback(() => {
    try {
      let res;
      if (element === "beam") res = beamCalc.analyze(inputs.beam);
      else if (element === "column") res = columnCalc.analyze(inputs.column);
      else res = slabCalc.analyze(inputs.slab);
      setResults(res);
      setHasCalculated(true);
      setActiveTab("results");
    } catch (err) {
      alert("Calculation error: " + err.message);
    }
  }, [element, inputs]);

  const handleReset = useCallback(() => {
    setInputs(prev => ({ ...prev, [element]: { ...DEFAULT_INPUTS[element] } }));
    setResults(null);
    setHasCalculated(false);
    setActiveTab("inputs");
  }, [element]);

  const currentInputs = inputs[element];

  const elementColors = { beam: "amber", column: "blue", slab: "emerald" };
  const color = elementColors[element];
  const colorClasses = {
    amber: { btn: "bg-amber-500 hover:bg-amber-400 text-slate-900", badge: "bg-amber-400/20 text-amber-300 border-amber-400/30", dot: "bg-amber-400" },
    blue: { btn: "bg-blue-500 hover:bg-blue-400 text-white", badge: "bg-blue-400/20 text-blue-300 border-blue-400/30", dot: "bg-blue-400" },
    emerald: { btn: "bg-emerald-500 hover:bg-emerald-400 text-slate-900", badge: "bg-emerald-400/20 text-emerald-300 border-emerald-400/30", dot: "bg-emerald-400" },
  };
  const cc = colorClasses[color];

  return (
    <div className={`min-h-screen ${darkMode ? 'bg-slate-950 text-slate-100' : 'bg-gray-50 text-slate-900'} font-mono`}>

      {/* ── Institute Credit Banner ── */}
      <div className={`w-full border-b ${darkMode ? 'bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 border-amber-500/30' : 'bg-gradient-to-r from-amber-50 via-white to-amber-50 border-amber-300'}`}>
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">

          {/* Left: Institute Identity */}
          <div className="flex items-center gap-3">
            {/* Emblem placeholder */}
            <div className="w-12 h-12 flex-shrink-0 rounded-full bg-amber-400/20 border-2 border-amber-400/50 flex items-center justify-center text-2xl select-none">
              🏛
            </div>
            <div>
              <div className={`text-sm font-black tracking-wide leading-tight ${darkMode ? 'text-amber-300' : 'text-amber-700'}`}>
                Govt. Polytechnic Pitthuwala, Dehradun
              </div>
              <div className={`text-xs font-semibold tracking-wider ${darkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                Department of Civil Engineering
              </div>
              <div className={`text-xs mt-0.5 ${darkMode ? 'text-slate-500' : 'text-slate-500'}`}>
                Head of Department:&nbsp;
                <span className={`font-bold ${darkMode ? 'text-slate-300' : 'text-slate-700'}`}>Mr. Rajeev Bhatt</span>
              </div>
            </div>
          </div>

          {/* Divider */}
          <div className={`hidden sm:block w-px h-12 ${darkMode ? 'bg-slate-700' : 'bg-amber-200'}`}></div>

          {/* Right: Developers */}
          <div className="text-center sm:text-right">
            <div className={`text-xs font-bold uppercase tracking-widest mb-1.5 ${darkMode ? 'text-amber-400' : 'text-amber-600'}`}>
              Developed By
            </div>
            <div className="flex flex-wrap justify-center sm:justify-end gap-x-3 gap-y-1">
              {["Sashwat Rawat", "Rudra Singh Chauhan", "Payal", "Saksham Mehra", "Subodh Nautiyal"].map((name, i) => (
                <span
                  key={i}
                  className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${
                    darkMode
                      ? 'bg-amber-400/10 border-amber-400/30 text-amber-200'
                      : 'bg-amber-100 border-amber-300 text-amber-800'
                  }`}
                >
                  {name}
                </span>
              ))}
            </div>
          </div>

        </div>
      </div>

      {/* Top Bar */}
      <header className={`sticky top-0 z-40 ${darkMode ? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-gray-200'} border-b backdrop-blur-sm`}>
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1">
              <div className="w-2 h-6 bg-amber-400 rounded-sm"></div>
              <div className="w-2 h-6 bg-blue-400 rounded-sm"></div>
              <div className="w-2 h-6 bg-emerald-400 rounded-sm"></div>
            </div>
            <div>
              <div className="text-base font-black tracking-tight">RCC DESIGN CALCULATOR</div>
              <div className="text-xs text-slate-500 tracking-widest">IS 456:2000 • ACADEMIC USE</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {results && (
              <button
                onClick={() => exportPDF(element, currentInputs, results)}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors border border-slate-600"
              >
                ↓ Export PDF
              </button>
            )}
            <button
              onClick={() => setShowFormulas(v => !v)}
              className={`px-3 py-1.5 text-xs rounded-lg transition-colors border ${showFormulas ? cc.badge + ' border-current' : 'bg-slate-700 hover:bg-slate-600 border-slate-600'}`}
            >
              ∑ Formulas
            </button>
            {/* ★ Show Graphs toggle — reveals live SVG chart panel */}
            <button
              onClick={() => setShowGraphs(v => !v)}
              className={`px-3 py-1.5 text-xs rounded-lg transition-colors border ${showGraphs ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' : 'bg-slate-700 hover:bg-slate-600 border-slate-600'}`}
            >
              {showGraphs ? '▲ Graphs' : '▼ Graphs'}
            </button>
            <button
              onClick={() => setDarkMode(v => !v)}
              className="px-3 py-1.5 text-xs bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors border border-slate-600"
            >
              {darkMode ? '☀' : '◑'}
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-6 flex gap-6">
        {/* Sidebar */}
        <aside className="w-48 flex-shrink-0 hidden lg:block">
          <div className={`sticky top-24 rounded-2xl border p-4 ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-gray-200'}`}>
            <div className="text-xs uppercase tracking-widest text-slate-500 font-bold mb-3">Element Type</div>
            {["beam", "column", "slab"].map(el => {
              const c = colorClasses[elementColors[el]];
              const isActive = element === el;
              return (
                <button
                  key={el}
                  onClick={() => { setElement(el); setResults(null); setHasCalculated(false); setActiveTab("inputs"); }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl mb-1.5 text-sm font-bold transition-all flex items-center gap-2.5 ${isActive ? c.badge + ' border' : 'hover:bg-slate-800/60 text-slate-400 border border-transparent'}`}
                >
                  <div className={`w-2 h-2 rounded-full ${isActive ? c.dot : 'bg-slate-600'}`}></div>
                  {el.toUpperCase()}
                </button>
              );
            })}

            <div className="border-t border-slate-700/50 mt-4 pt-4">
              <div className="text-xs uppercase tracking-widest text-slate-500 font-bold mb-3">Navigation</div>
              {["inputs", "results", "graphs"].map(tab => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`w-full text-left px-3 py-2 rounded-xl mb-1 text-xs font-semibold transition-all ${activeTab === tab ? 'bg-slate-700 text-slate-100' : 'text-slate-500 hover:text-slate-300'}`}
                >
                  {tab === "inputs" ? "⊞ Inputs" : tab === "results" ? "⊟ Results" : "◈ Graphs"}
                  {tab === "results" && hasCalculated && (
                    <span className={`ml-1.5 inline-block w-1.5 h-1.5 rounded-full ${results?.isSafe ? 'bg-green-400' : 'bg-red-400'}`}></span>
                  )}
                  {tab === "graphs" && <span className="ml-1.5 inline-block text-emerald-500">★</span>}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0 space-y-6">
          {/* Mobile element selector */}
          <div className="lg:hidden flex gap-2">
            {["beam", "column", "slab"].map(el => {
              const c = colorClasses[elementColors[el]];
              return (
                <button key={el} onClick={() => { setElement(el); setResults(null); setHasCalculated(false); setActiveTab("inputs"); }}
                  className={`flex-1 py-2 rounded-xl text-xs font-black border transition-all ${element === el ? c.badge + ' border-current' : 'border-slate-700 text-slate-500'}`}>
                  {el.toUpperCase()}
                </button>
              );
            })}
          </div>

          {/* Element header */}
          <div className={`rounded-2xl p-5 border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-gray-200'}`}>
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <div className={`w-1 h-12 rounded-full ${cc.dot}`}></div>
                <div>
                  <div className="text-xl font-black tracking-tight">{element.toUpperCase()} DESIGN</div>
                  <div className="text-xs text-slate-500">
                    {element === "beam" ? "Singly Reinforced, Simply Supported" :
                     element === "column" ? "Axially Loaded, Short/Long Column" :
                     "One-way Slab, IS 456:2000"}
                  </div>
                </div>
              </div>
              {/* Mobile tabs */}
              <div className="flex gap-1 lg:hidden">
                {["inputs", "results", "graphs"].map(tab => (
                  <button key={tab} onClick={() => setActiveTab(tab)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${activeTab === tab ? cc.btn : 'bg-slate-700 text-slate-400'}`}>
                    {tab === "graphs" ? "◈" : tab}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            {/* Input Panel */}
            {(activeTab === "inputs" || window.innerWidth >= 1024) && (
              <div className={`rounded-2xl border p-5 space-y-5 ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-gray-200'} lg:block ${activeTab !== 'inputs' ? 'hidden lg:block' : ''}`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black uppercase tracking-widest text-slate-400">Input Parameters</h2>
                  <button onClick={handleReset} className="text-xs text-slate-500 hover:text-slate-300 transition-colors">↺ Reset</button>
                </div>
                {element === "beam" && <BeamInputs inputs={currentInputs} onChange={handleInputChange} />}
                {element === "column" && <ColumnInputs inputs={currentInputs} onChange={handleInputChange} />}
                {element === "slab" && <SlabInputs inputs={currentInputs} onChange={handleInputChange} />}

                <button onClick={handleCalculate}
                  className={`w-full py-3 rounded-xl font-black text-sm tracking-wider transition-all active:scale-95 ${cc.btn}`}>
                  ⚡ CALCULATE
                </button>
              </div>
            )}

            {/* Results Panel */}
            <div className={`space-y-4 ${activeTab !== 'results' ? 'hidden lg:block' : ''}`}>
              {!hasCalculated ? (
                <div className={`rounded-2xl border p-10 text-center ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-gray-200'}`}>
                  <div className="text-5xl mb-4 opacity-20">⚙</div>
                  <div className="text-slate-500 text-sm">Enter parameters and press Calculate</div>
                </div>
              ) : results && (
                <>
                  {/* Verdict */}
                  <VerdictBanner isSafe={results.isSafe} safetyRatio={results.safetyRatio} warnings={results.warnings} />

                  {/* Quick Summary */}
                  <div className="grid grid-cols-2 gap-3">
                    {element === "beam" && <>
                      <SummaryCard label="Neutral Axis xu" value={results.xu} unit="mm" />
                      <SummaryCard label="xu_max" value={results.xuMax} unit="mm" />
                      <SummaryCard label="Moment of Resistance" value={results.Mu ? (results.Mu/1e6).toFixed(3) : "—"} unit="kN·m" highlight />
                      <SummaryCard label="Applied Moment" value={results.Mapplied ? (results.Mapplied/1e6).toFixed(3) : "—"} unit="kN·m" />
                      <SummaryCard label="Section Type" value={results.sectionType} />
                      <SummaryCard label="Tensile Force" value={results.T ? (results.T/1000).toFixed(1) : "—"} unit="kN" />
                    </>}
                    {element === "column" && <>
                      <SummaryCard label="Load Capacity" value={results.Pu_cap ? (results.Pu_cap/1000).toFixed(1) : "—"} unit="kN" highlight />
                      <SummaryCard label="Applied Load" value={inputs.column.Pu ? (inputs.column.Pu/1000).toFixed(1) : "—"} unit="kN" />
                      <SummaryCard label="Column Type" value={results.colType} />
                      <SummaryCard label="Steel Ratio" value={results.steelRatio ? results.steelRatio.toFixed(2) : "—"} unit="%" />
                    </>}
                    {element === "slab" && <>
                      <SummaryCard label="Applied Moment" value={results.Mu ? (results.Mu/1e6).toFixed(3) : "—"} unit="kN·m/m" highlight />
                      <SummaryCard label="Req. Eff. Depth" value={results.dReq ? results.dReq.toFixed(1) : "—"} unit="mm" />
                      <SummaryCard label="Prov. Eff. Depth" value={results.d} unit="mm" />
                      <SummaryCard label="Req. Steel" value={results.AstReq ? results.AstReq.toFixed(1) : "—"} unit="mm²/m" />
                    </>}
                  </div>

                  {/* Steps */}
                  <div className={`rounded-2xl border p-5 ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-gray-200'}`}>
                    <h3 className="text-sm font-black uppercase tracking-widest text-slate-400 mb-4">Step-by-Step Calculations</h3>
                    <div className="space-y-2 max-h-96 overflow-y-auto pr-1 custom-scrollbar">
                      {results.steps.map((step, i) => <ResultStep key={i} step={step} index={i} />)}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* ★ GRAPH PANEL
              Shown when:
                - "▼ Graphs" button toggled ON (header)
                - "◈ Graphs" tab selected (sidebar / mobile)
              Updates in real-time via useMemo — no calculate needed.
              onInputChange: drag events on graphs write directly back
              into the same inputs state the text fields use.
          */}
          {(showGraphs || activeTab === "graphs") && (
            <div className={`rounded-2xl border p-5 ${darkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-gray-200'}`}>
              <GraphPanel
                element={element}
                inputs={inputs}
                darkMode={darkMode}
                onInputChange={(el, field, val) => {
                  // Identical to typing in the input panel —
                  // updates inputs state for the given element + field
                  setInputs(prev => ({
                    ...prev,
                    [el]: { ...prev[el], [field]: val }
                  }));
                  setHasCalculated(false); // mark as needing recalc
                }}
              />
            </div>
          )}

          {/* Formulas Panel */}
          {showFormulas && (
            <div className={`rounded-2xl border p-5 ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-gray-200'}`}>
              <FormulasPanel element={element} />
            </div>
          )}

          {/* Footer */}
          <div className="text-center text-xs text-slate-600 pb-4">
            RCC Structural Design Calculator • IS 456:2000 Reference • FROM CIVIL ENGINEERS FOR CIVIL ENGINEERS.
          </div>
        </main>
      </div>
    </div>
  );
}
