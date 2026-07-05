/* ═══════ Quanta — Unit-wise Theory, Formulas, Concepts & Graphs ═══════ */
/* Structure: each unit → topics → concepts (pts) + formulas; optional graphs per unit */

const AX = (p) => p; // helper no-op (kept for readability)

const THEORY = [

/* ───────────────────────── PART A : GENERAL APTITUDE ───────────────────────── */
{
  id: 0, code: "A", name: "General Aptitude (Part A)", icon: "🧠", color: "#f59e0b",
  about: "20 questions in the exam, best 15 counted (2 marks each, −0.5 negative). Covers numerical ability, reasoning, data interpretation and basic geometry. Easiest 30 marks of the paper — never skip it.",
  topics: [
    {
      t: "Number Series & Sequences",
      pts: [
        "Check differences first (arithmetic), then ratios (geometric), then second differences (quadratic, e.g. n²+n).",
        "Common patterns: squares, cubes, primes, Fibonacci (each term = sum of previous two), alternating series (two interleaved series).",
        "Letter series: convert letters to positions A=1 … Z=26 and look for the same numeric pattern."
      ],
      formulas: [
        { n: "Sum of first n naturals", f: "Σn = n(n+1)/2", note: "Sum of squares: n(n+1)(2n+1)/6; cubes: [n(n+1)/2]²" },
        { n: "AP nth term / sum", f: "aₙ = a + (n−1)d ;  Sₙ = n/2 [2a + (n−1)d]", note: "" },
        { n: "GP nth term / sum", f: "aₙ = arⁿ⁻¹ ;  Sₙ = a(rⁿ−1)/(r−1) ;  S∞ = a/(1−r), |r|<1", note: "" }
      ]
    },
    {
      t: "Percentages, Profit–Loss & Ratio",
      pts: [
        "Successive change of a% then b%: net = a + b + ab/100 (use signs). E.g. +20% then −20% → −4%.",
        "If price rises x%, consumption must fall by 100x/(100+x)% to keep expenditure same.",
        "Ratio problems: introduce a common multiplier k (quantities = 2k, 3k …) and solve.",
        "CP/SP: Profit% = (SP−CP)/CP × 100. Discount is always on marked price."
      ],
      formulas: [
        { n: "Successive % change", f: "net% = a + b + ab/100", note: "works for discounts, growth, areas" },
        { n: "Simple / Compound interest", f: "SI = PRT/100 ;  A = P(1 + r/100)ᵗ", note: "CI−SI (2 yrs) = P(r/100)²" },
        { n: "Mixture (alligation)", f: "cheap : dear = (d − m) : (m − c)", note: "m = mean price" }
      ]
    },
    {
      t: "Time, Speed, Distance & Work",
      pts: [
        "Average speed over equal distances = harmonic mean: 2v₁v₂/(v₁+v₂) — NOT the arithmetic mean.",
        "Relative speed: opposite directions add, same direction subtract. Train crossing a platform covers (train + platform) length.",
        "Work: rates add. If A takes a days and B takes b days, together they take ab/(a+b) days.",
        "Pipes: outlet pipe contributes negative rate.",
        "Boats: downstream v+u, upstream v−u; stream speed u = (down − up)/2."
      ],
      formulas: [
        { n: "Average speed (equal distances)", f: "v_avg = 2v₁v₂/(v₁+v₂)", note: "" },
        { n: "Work together", f: "T = ab/(a+b)", note: "3 workers: abc/(ab+bc+ca)" },
        { n: "Clock angle", f: "θ = |30H − 5.5M|", note: "minute hand 6°/min, hour hand 0.5°/min" }
      ]
    },
    {
      t: "Probability & Combinatorics",
      pts: [
        "P(at least one) = 1 − P(none). Fastest route for 'at least' questions.",
        "Independent events multiply; mutually exclusive events add.",
        "Arrangements of a word with repeated letters: n!/(p!·q!…).",
        "Two dice: 36 outcomes; sum s (2–7) has (s−1) ways, sum s (8–12) has (13−s) ways."
      ],
      formulas: [
        { n: "Permutations / Combinations", f: "ⁿPᵣ = n!/(n−r)! ;  ⁿCᵣ = n!/[r!(n−r)!]", note: "ⁿCᵣ = ⁿCₙ₋ᵣ" },
        { n: "Binomial probability", f: "P(k) = ⁿCₖ pᵏ(1−p)ⁿ⁻ᵏ", note: "mean np, variance np(1−p)" },
        { n: "At least one success", f: "P = 1 − (1−p)ⁿ", note: "" }
      ]
    },
    {
      t: "Geometry & Mensuration",
      pts: [
        "Largest rectangle inscribed in a circle is a square; largest triangle in a circle is equilateral.",
        "Painted cube n×n×n: 3 faces → 8 (corners), 2 faces → 12(n−2), 1 face → 6(n−2)², none → (n−2)³.",
        "Angles: sum of interior angles of n-gon = (n−2)×180°. Each angle of regular hexagon = 120°.",
        "Similar figures: areas scale as (ratio)², volumes as (ratio)³."
      ],
      formulas: [
        { n: "Circle / Sphere", f: "A = πr², C = 2πr ;  V = 4πr³/3, S = 4πr²", note: "" },
        { n: "Cylinder / Cone", f: "V = πr²h ;  V = πr²h/3, slant ℓ = √(r²+h²)", note: "" },
        { n: "Squares on n×n board", f: "Σk² = n(n+1)(2n+1)/6", note: "chessboard (8×8): 204 squares, 1296 rectangles" }
      ]
    },
    {
      t: "Logical Reasoning & Data Interpretation",
      pts: [
        "Blood relations: draw a family tree symbolically (△ male, ○ female) — never solve in your head.",
        "Direction sense: track (x,y) displacement; final distance = √(x²+y²).",
        "Calendar: odd days method — ordinary year shifts weekday by 1, leap year by 2.",
        "DI: read axis labels & units first; estimate before calculating; percentages of percentages trip most people.",
        "Venn diagrams: |A∪B| = |A| + |B| − |A∩B|; use it for 'both/only/neither' counting."
      ],
      formulas: [
        { n: "Inclusion–Exclusion (3 sets)", f: "|A∪B∪C| = Σ|A| − Σ|A∩B| + |A∩B∩C|", note: "" },
        { n: "Handshakes / matches", f: "ⁿC₂ = n(n−1)/2", note: "round-robin games among n players" }
      ]
    }
  ],
  graphs: []
},

/* ───────────────────────── UNIT 1 : MATHEMATICAL PHYSICS ───────────────────────── */
{
  id: 1, code: "I", name: "Mathematical Physics", icon: "🧮", color: "#8b5cf6",
  about: "The toolbox for every other unit — vector calculus, matrices, complex analysis, ODEs/PDEs, transforms and probability. Direct questions are usually quick marks if the standard results are memorised.",
  topics: [
    {
      t: "Vector Calculus",
      pts: [
        "∇·(∇×A) = 0 and ∇×(∇f) = 0 — identically. Any curl-free field is a gradient; any divergence-free field is a curl.",
        "∇·(r̂/r²) = 4πδ³(r): zero everywhere except the origin — the key to Gauss's law.",
        "Gauss (divergence) theorem converts volume ↔ surface integrals; Stokes converts surface ↔ line integrals.",
        "In curvilinear coordinates remember the scale factors: spherical (1, r, r sinθ), cylindrical (1, ρ, 1)."
      ],
      formulas: [
        { n: "Divergence theorem", f: "∮ₛ A·da = ∫ᵥ (∇·A) dV", note: "" },
        { n: "Stokes' theorem", f: "∮ A·dl = ∫ₛ (∇×A)·da", note: "" },
        { n: "Laplacian (spherical, radial)", f: "∇²f = (1/r²) ∂/∂r (r² ∂f/∂r) + angular terms", note: "∇²(1/r) = −4πδ³(r)" },
        { n: "BAC–CAB rule", f: "A×(B×C) = B(A·C) − C(A·B)", note: "" }
      ]
    },
    {
      t: "Linear Algebra & Matrices",
      pts: [
        "Trace = sum of eigenvalues; determinant = product of eigenvalues (works even when not diagonalisable, via characteristic polynomial).",
        "Hermitian matrices: real eigenvalues, orthogonal eigenvectors. Unitary: eigenvalues on unit circle |λ|=1.",
        "Pauli matrices: σᵢσⱼ = δᵢⱼI + iεᵢⱼₖσₖ; each has eigenvalues ±1, trace 0, det −1.",
        "Similar matrices share eigenvalues, trace, determinant and rank.",
        "Cayley–Hamilton: every matrix satisfies its own characteristic equation — use it to compute high powers or inverses."
      ],
      formulas: [
        { n: "Eigenvalue equation", f: "det(A − λI) = 0", note: "" },
        { n: "Pauli algebra", f: "[σᵢ,σⱼ] = 2iεᵢⱼₖσₖ ;  {σᵢ,σⱼ} = 2δᵢⱼI", note: "σᵢ² = I" },
        { n: "2×2 eigenvalues", f: "λ = ½[T ± √(T² − 4D)]", note: "T = trace, D = det" }
      ]
    },
    {
      t: "Complex Analysis",
      pts: [
        "Analytic ⇔ Cauchy–Riemann: uₓ = v_y, u_y = −vₓ. Real & imaginary parts are harmonic.",
        "Residue at simple pole z₀ of f = g/h: g(z₀)/h′(z₀). At pole of order m: differentiate (m−1) times.",
        "Contour trick: ∫₀^∞ dx/(x²+a²) = π/2a. Jordan's lemma closes contours for eⁱᵏˣ factors (upper half plane if k>0).",
        "Number of zeros − poles inside contour = (1/2πi)∮ f′/f dz (argument principle)."
      ],
      formulas: [
        { n: "Cauchy integral formula", f: "f(z₀) = (1/2πi) ∮ f(z)/(z−z₀) dz", note: "fⁿ(z₀) = n!/(2πi) ∮ f/(z−z₀)ⁿ⁺¹ dz" },
        { n: "Residue theorem", f: "∮ f dz = 2πi Σ Res(f)", note: "" },
        { n: "Standard integral", f: "∫₋∞^∞ dx/(x²+a²) = π/a", note: "Res of 1/(z²+a²) at ia is 1/2ia" }
      ]
    },
    {
      t: "Differential Equations & Special Functions",
      pts: [
        "Second solutions & singular points: x=0 is a regular singular point if xP(x), x²Q(x) analytic (Frobenius applies).",
        "Legendre Pₗ(x): orthogonal on [−1,1] with weight 1, Pₗ(1)=1. Generating function is the multipole expansion.",
        "Hermite ↔ harmonic oscillator; Laguerre ↔ hydrogen radial; Bessel ↔ cylindrical problems; spherical harmonics ↔ angular part of ∇².",
        "Sturm–Liouville: eigenfunctions with different eigenvalues are orthogonal with weight w(x)."
      ],
      formulas: [
        { n: "Legendre orthogonality", f: "∫₋₁¹ Pₗ Pₘ dx = 2δₗₘ/(2l+1)", note: "" },
        { n: "Legendre generating fn", f: "(1 − 2xt + t²)^{−1/2} = Σ Pₗ(x) tˡ", note: "basis of multipole expansion" },
        { n: "Rodrigues (Legendre)", f: "Pₗ(x) = (1/2ˡl!) dˡ/dxˡ (x²−1)ˡ", note: "" },
        { n: "Gamma function", f: "Γ(n+1) = nΓ(n) = n! ;  Γ(1/2) = √π", note: "" }
      ]
    },
    {
      t: "Fourier & Laplace Transforms",
      pts: [
        "Fourier transform of a Gaussian is a Gaussian: width in x and width in k are inversely related (Δx·Δk ~ 1) — the uncertainty principle in disguise.",
        "Derivative rule: FT[f′(x)] = ik F(k); turns ODEs into algebra.",
        "Convolution theorem: FT of a convolution = product of FTs.",
        "Laplace transform handles initial value problems: L[f′] = sF(s) − f(0).",
        "Parseval: total power is the same in time and frequency domain."
      ],
      formulas: [
        { n: "Fourier pair", f: "F(k) = ∫ f(x) e^{−ikx} dx ;  f(x) = (1/2π) ∫ F(k) e^{ikx} dk", note: "" },
        { n: "Gaussian FT", f: "e^{−ax²} → √(π/a) · e^{−k²/4a}", note: "" },
        { n: "Useful Laplace", f: "L[tⁿ] = n!/sⁿ⁺¹ ;  L[e^{at}] = 1/(s−a) ;  L[sin ωt] = ω/(s²+ω²)", note: "" },
        { n: "Dirac delta", f: "δ(x) = (1/2π) ∫ e^{ikx} dk ;  δ(ax) = δ(x)/|a|", note: "δ(f(x)) = Σ δ(x−xᵢ)/|f′(xᵢ)|" }
      ]
    },
    {
      t: "Probability & Statistics",
      pts: [
        "Poisson: events at constant rate; mean = variance = λ. Limit of binomial for large n, small p.",
        "Gaussian: 68–95–99.7% within 1σ–2σ–3σ.",
        "Central limit theorem: sum of many independent variables → Gaussian, σ of mean = σ/√N.",
        "Propagation of errors: add relative errors in quadrature for products/quotients."
      ],
      formulas: [
        { n: "Poisson distribution", f: "P(k) = λᵏe^{−λ}/k!", note: "mean = variance = λ" },
        { n: "Gaussian", f: "P(x) = (1/σ√2π) e^{−(x−μ)²/2σ²}", note: "" },
        { n: "Error propagation", f: "(δf/f)² = (δx/x)² + (δy/y)²  for f = xy or x/y", note: "f = xⁿ → δf/f = n δx/x" }
      ]
    }
  ],
  graphs: [
    { cap: "Gaussian and its Fourier transform — narrow in x ⇒ broad in k",
      svg: "<svg viewBox='0 0 280 140' xmlns='http://www.w3.org/2000/svg'><path d='M10 120 H270 M140 120 V15' stroke='var(--muted)' stroke-width='1' fill='none'/><path d='M60 118 C 100 118 120 25 140 25 C 160 25 180 118 220 118' stroke='#8b5cf6' stroke-width='2.5' fill='none'/><path d='M20 116 C 80 116 100 70 140 70 C 180 70 200 116 260 116' stroke='#34d2ff' stroke-width='2.5' fill='none' stroke-dasharray='5 4'/><text x='150' y='38' fill='#8b5cf6' font-size='11'>f(x)</text><text x='210' y='80' fill='#34d2ff' font-size='11'>F(k)</text></svg>" }
  ]
},

/* ───────────────────────── UNIT 2 : CLASSICAL MECHANICS ───────────────────────── */
{
  id: 2, code: "II", name: "Classical Mechanics", icon: "⚙️", color: "#f97316",
  about: "Newtonian, Lagrangian & Hamiltonian dynamics, central forces, small oscillations, rigid bodies and special relativity. Lagrangian/Hamiltonian + relativity questions appear every single year.",
  topics: [
    {
      t: "Newtonian & Rotational Dynamics",
      pts: [
        "Work–energy theorem: W_net = ΔKE. Conservative force ⇔ ∇×F = 0 ⇔ F = −∇V.",
        "Moment of inertia: solid sphere 2/5 MR², hollow sphere 2/3 MR², disc ½MR², rod (centre) ML²/12, rod (end) ML²/3.",
        "Parallel axis: I = I_cm + Md². Perpendicular axis (laminar): I_z = I_x + I_y.",
        "Rolling without slipping: v = ωR; KE = ½mv²(1 + k²/R²) where I = mk²."
      ],
      formulas: [
        { n: "Angular momentum & torque", f: "L = r × p ;  τ = dL/dt", note: "central force ⇒ L conserved" },
        { n: "Rolling on incline", f: "a = g sinθ / (1 + I/mR²)", note: "sphere beats disc beats hoop" },
        { n: "Escape velocity", f: "v_esc = √(2GM/R)", note: "11.2 km/s for Earth" }
      ]
    },
    {
      t: "Lagrangian & Hamiltonian Formalism",
      pts: [
        "L = T − V; Euler–Lagrange: d/dt(∂L/∂q̇) − ∂L/∂q = 0.",
        "Cyclic coordinate (q absent from L) ⇒ conjugate momentum p = ∂L/∂q̇ is conserved.",
        "H = Σ pq̇ − L. If L has no explicit time dependence, H is conserved; if also T is quadratic in q̇, then H = T + V = E.",
        "Poisson brackets: {q,p} = 1; dA/dt = {A,H} + ∂A/∂t. {A,H} = 0 ⇒ A conserved.",
        "Canonical transformation preserves Poisson brackets; generating functions link old & new variables."
      ],
      formulas: [
        { n: "Euler–Lagrange", f: "d/dt(∂L/∂q̇ᵢ) = ∂L/∂qᵢ", note: "" },
        { n: "Hamilton's equations", f: "q̇ = ∂H/∂p ;  ṗ = −∂H/∂q", note: "" },
        { n: "Fundamental Poisson brackets", f: "{qᵢ,pⱼ} = δᵢⱼ ;  {qᵢ,qⱼ} = {pᵢ,pⱼ} = 0", note: "{Lₓ,L_y} = L_z" },
        { n: "Charged particle Lagrangian", f: "L = ½mv² − qφ + q v·A", note: "p = mv + qA (canonical ≠ kinetic!)" }
      ]
    },
    {
      t: "Central Forces & Orbits",
      pts: [
        "Reduce two-body to one body of reduced mass μ = m₁m₂/(m₁+m₂) moving in V(r).",
        "Effective potential V_eff = V(r) + L²/2μr²; circular orbit at minimum of V_eff.",
        "Kepler: bound orbits are ellipses; E < 0 bound, E = 0 parabola, E > 0 hyperbola. T² ∝ a³.",
        "Closed orbits only for V ∝ r² and V ∝ −1/r (Bertrand's theorem).",
        "Stable circular orbit for F ∝ −rⁿ requires n > −3."
      ],
      formulas: [
        { n: "Effective potential", f: "V_eff(r) = V(r) + L²/(2μr²)", note: "" },
        { n: "Kepler energy", f: "E = −GMm/2a", note: "a = semi-major axis" },
        { n: "Orbit equation", f: "d²u/dθ² + u = −μF(1/u)/(L²u²),  u = 1/r", note: "" },
        { n: "Virial theorem", f: "2⟨T⟩ = n⟨V⟩ for V ∝ rⁿ", note: "gravity: 2⟨T⟩ = −⟨V⟩, E = −⟨T⟩" }
      ]
    },
    {
      t: "Small Oscillations & Normal Modes",
      pts: [
        "Expand V about minimum: ω = √(V″(x₀)/m).",
        "N coupled oscillators → N normal modes; solve det(V − ω²T) = 0.",
        "Two identical coupled pendula: symmetric mode ω₁ = √(g/l), antisymmetric ω₂ = √(g/l + 2k/m).",
        "Damped oscillator: underdamped ω′ = √(ω₀² − γ²); quality factor Q = ω₀/2γ.",
        "Driven oscillator: amplitude resonance at ω = √(ω₀² − 2γ²); velocity/power resonance exactly at ω₀."
      ],
      formulas: [
        { n: "Damped oscillator", f: "x(t) = A e^{−γt} cos(ω′t + φ)", note: "γ = b/2m" },
        { n: "Resonance amplitude", f: "A(ω) = F₀/m / √[(ω₀²−ω²)² + 4γ²ω²]", note: "" },
        { n: "Q factor", f: "Q = ω₀/Δω = ω₀/2γ", note: "energy decays as e^{−ω₀t/Q}" }
      ]
    },
    {
      t: "Special Relativity",
      pts: [
        "Time dilation Δt = γΔτ; length contraction L = L₀/γ. Moving clocks run slow, moving rods shrink along motion.",
        "Velocity addition: u′ = (u − v)/(1 − uv/c²) — never exceeds c.",
        "Invariant: E² − (pc)² = (mc²)². Photon: E = pc.",
        "Relativistic Doppler: ν = ν₀√[(1+β)/(1−β)] for approach.",
        "Kinetic energy T = (γ−1)mc²; for v≪c reduces to ½mv²."
      ],
      formulas: [
        { n: "Lorentz factor", f: "γ = 1/√(1−v²/c²)", note: "" },
        { n: "Energy–momentum", f: "E = γmc² ;  p = γmv ;  E² = p²c² + m²c⁴", note: "" },
        { n: "Velocity addition", f: "u′ = (u+v)/(1+uv/c²)", note: "" },
        { n: "Invariant interval", f: "s² = c²t² − x²", note: "same in all inertial frames" }
      ]
    }
  ],
  graphs: [
    { cap: "Effective potential for attractive 1/r force — minimum ⇒ stable circular orbit",
      svg: "<svg viewBox='0 0 280 150' xmlns='http://www.w3.org/2000/svg'><path d='M30 10 V130 H270' stroke='var(--muted)' stroke-width='1' fill='none'/><path d='M42 12 C 50 60 60 95 85 108 C 115 122 160 100 250 78' stroke='#f97316' stroke-width='2.5' fill='none'/><path d='M30 84 H270' stroke='var(--muted)' stroke-width='.7' stroke-dasharray='4 4'/><circle cx='97' cy='111' r='3.5' fill='#2fd08c'/><text x='104' y='124' fill='var(--muted)' font-size='10'>stable orbit</text><text x='236' y='72' fill='var(--muted)' font-size='10'>E=0</text><text x='12' y='20' fill='var(--muted)' font-size='11'>V</text><text x='262' y='143' fill='var(--muted)' font-size='11'>r</text></svg>" },
    { cap: "Amplitude resonance — sharper peak for higher Q",
      svg: "<svg viewBox='0 0 280 150' xmlns='http://www.w3.org/2000/svg'><path d='M30 10 V130 H270' stroke='var(--muted)' stroke-width='1' fill='none'/><path d='M35 118 C 90 112 115 20 140 20 C 165 20 190 112 265 118' stroke='#f97316' stroke-width='2.5' fill='none'/><path d='M35 122 C 90 116 110 70 140 70 C 170 70 200 116 265 122' stroke='#34d2ff' stroke-width='2.5' fill='none' stroke-dasharray='5 4'/><text x='148' y='30' fill='#f97316' font-size='10'>high Q</text><text x='195' y='80' fill='#34d2ff' font-size='10'>low Q</text><text x='134' y='145' fill='var(--muted)' font-size='10'>ω₀</text></svg>" }
  ]
},

/* ───────────────────────── UNIT 3 : ELECTROMAGNETIC THEORY ───────────────────────── */
{
  id: 3, code: "III", name: "Electromagnetic Theory", icon: "⚡", color: "#eab308",
  about: "Electrostatics, magnetostatics, Maxwell's equations, EM waves in media, radiation and relativistic electrodynamics. Boundary conditions + wave propagation are the exam's favourite themes.",
  topics: [
    {
      t: "Electrostatics",
      pts: [
        "Gauss's law shines with symmetry: sphere E ∝ 1/r² outside, ∝ r inside (uniform); infinite line E = λ/2πε₀ρ; infinite sheet E = σ/2ε₀ (constant!).",
        "Conductor: E inside = 0, field just outside = σ/ε₀ n̂, surface is equipotential.",
        "Method of images: charge q at d above grounded plane → image −q at −d; force = −q²/4πε₀(2d)².",
        "Multipole expansion: monopole 1/r, dipole 1/r², quadrupole 1/r³. Dipole field falls as 1/r³.",
        "Energy density u = ε₀E²/2; capacitor energy ½CV²."
      ],
      formulas: [
        { n: "Gauss's law", f: "∮ E·da = Q_enc/ε₀  ;  ∇·E = ρ/ε₀", note: "" },
        { n: "Dipole potential & field", f: "V = p cosθ/4πε₀r² ;  E ∝ (2cosθ r̂ + sinθ θ̂)/r³", note: "" },
        { n: "Poisson / Laplace", f: "∇²V = −ρ/ε₀ ;  ∇²V = 0", note: "uniqueness theorem justifies images" },
        { n: "Parallel plate capacitor", f: "C = ε₀εᵣA/d", note: "dielectric multiplies C by εᵣ" }
      ]
    },
    {
      t: "Magnetostatics",
      pts: [
        "Biot–Savart for loops/segments; Ampère's law for symmetry: solenoid B = μ₀nI inside (0 outside), toroid B = μ₀NI/2πr.",
        "No magnetic monopoles: ∇·B = 0 always; B lines close on themselves.",
        "Force on wire F = IL×B; between parallel wires: μ₀I₁I₂/2πd per length (parallel currents attract).",
        "Vector potential B = ∇×A; Coulomb gauge ∇·A = 0.",
        "Magnetic dipole: τ = m×B, U = −m·B, m = IA."
      ],
      formulas: [
        { n: "Biot–Savart", f: "dB = (μ₀/4π) I dl×r̂ / r²", note: "circular loop centre: B = μ₀I/2R" },
        { n: "Ampère's law", f: "∮ B·dl = μ₀ I_enc", note: "+ μ₀ε₀ dΦ_E/dt (Maxwell's fix)" },
        { n: "Cyclotron motion", f: "r = mv/qB ;  ω_c = qB/m", note: "frequency independent of speed (non-rel.)" }
      ]
    },
    {
      t: "Maxwell's Equations & EM Waves",
      pts: [
        "The four equations in vacuum give wave equation with c = 1/√(μ₀ε₀).",
        "Plane wave: E ⊥ B ⊥ k; |E| = c|B|; energy shared equally between E and B fields.",
        "Poynting vector S = E×B/μ₀ gives energy flux; intensity I = ε₀cE₀²/2.",
        "Radiation pressure: P = I/c (absorber), 2I/c (perfect reflector).",
        "Boundary conditions: E∥ and B⊥ continuous; D⊥ jumps by σ_f, H∥ jumps by K_f."
      ],
      formulas: [
        { n: "Maxwell (differential)", f: "∇·E=ρ/ε₀, ∇·B=0, ∇×E=−∂B/∂t, ∇×B=μ₀J+μ₀ε₀∂E/∂t", note: "" },
        { n: "Wave equation", f: "∇²E = μ₀ε₀ ∂²E/∂t²", note: "v = c/n, n = √(εᵣμᵣ)" },
        { n: "Poynting / intensity", f: "S = (E×B)/μ₀ ;  ⟨S⟩ = ε₀cE₀²/2", note: "" }
      ]
    },
    {
      t: "Waves in Media, Reflection & Polarization",
      pts: [
        "In a conductor waves damp with skin depth δ = √(2/μσω) — good conductors expel high-frequency fields.",
        "Brewster angle tanθ_B = n₂/n₁: reflected light fully s-polarized. For glass (n=1.5), θ_B ≈ 56.3°.",
        "Total internal reflection beyond θ_c = sin⁻¹(n₂/n₁); evanescent wave decays exponentially.",
        "Normal-incidence reflectance R = [(n₁−n₂)/(n₁+n₂)]²: 4% per glass–air surface.",
        "Dispersion: group velocity v_g = dω/dk carries energy/information; v_p = ω/k can exceed c."
      ],
      formulas: [
        { n: "Skin depth", f: "δ = √(2/μσω)", note: "smaller for better conductors & higher ω" },
        { n: "Brewster angle", f: "tan θ_B = n₂/n₁", note: "θ_B + θ_refr = 90°" },
        { n: "Group / phase velocity", f: "v_g = dω/dk ;  v_p = ω/k", note: "v_g v_p = c² in waveguide/plasma" },
        { n: "Plasma frequency", f: "ωₚ² = ne²/mε₀", note: "ω < ωₚ ⇒ wave reflected (ionosphere)" }
      ]
    },
    {
      t: "Radiation & Potentials",
      pts: [
        "Accelerating charges radiate: Larmor P = q²a²/6πε₀c³. No radiation for uniform velocity.",
        "Dipole radiation power ∝ ω⁴ (Rayleigh scattering, blue sky); pattern ∝ sin²θ, zero along dipole axis.",
        "Gauge freedom: A → A + ∇χ, V → V − ∂χ/∂t leaves E, B unchanged. Lorenz gauge symmetrises the wave equations.",
        "Retarded potentials: fields respond after delay r/c — causality built into electrodynamics.",
        "E and B mix under Lorentz transformation; E·B and E² − c²B² are the invariants."
      ],
      formulas: [
        { n: "Larmor power", f: "P = q²a² / 6πε₀c³", note: "relativistic: multiply by γ⁶ (linear acc.)" },
        { n: "Dipole radiation", f: "⟨P⟩ = μ₀ p₀² ω⁴ / 12πc", note: "∝ ω⁴: why sky is blue" },
        { n: "Lorenz gauge", f: "∇·A + (1/c²) ∂V/∂t = 0", note: "" }
      ]
    }
  ],
  graphs: [
    { cap: "Dipole radiation pattern ∝ sin²θ — no radiation along the axis",
      svg: "<svg viewBox='0 0 280 150' xmlns='http://www.w3.org/2000/svg'><line x1='140' y1='15' x2='140' y2='135' stroke='var(--muted)' stroke-width='1' stroke-dasharray='4 4'/><ellipse cx='95' cy='75' rx='42' ry='30' fill='none' stroke='#eab308' stroke-width='2.5'/><ellipse cx='185' cy='75' rx='42' ry='30' fill='none' stroke='#eab308' stroke-width='2.5'/><circle cx='140' cy='75' r='4' fill='#eab308'/><text x='148' y='24' fill='var(--muted)' font-size='10'>dipole axis</text><text x='80' y='79' fill='var(--muted)' font-size='10'>max</text></svg>" }
  ]
},

/* ───────────────────────── UNIT 4 : QUANTUM MECHANICS ───────────────────────── */
{
  id: 4, code: "IV", name: "Quantum Mechanics", icon: "🌀", color: "#06b6d4",
  about: "The highest-weightage unit. Formalism, exactly solvable potentials, angular momentum, hydrogen atom, perturbation theory and identical particles. Expect 8–12 questions across B & C.",
  topics: [
    {
      t: "Formalism & Operators",
      pts: [
        "Observables ↔ Hermitian operators: real eigenvalues, orthogonal eigenstates, complete basis.",
        "[x̂, p̂] = iħ ⇒ Δx·Δp ≥ ħ/2. Generalised: ΔAΔB ≥ |⟨[A,B]⟩|/2.",
        "Compatible observables (commuting operators) share eigenstates and can be known simultaneously.",
        "Time evolution: iħ ∂ψ/∂t = Ĥψ; stationary states pick up phase e^{−iEt/ħ}.",
        "Ehrenfest: d⟨x⟩/dt = ⟨p⟩/m, d⟨p⟩/dt = −⟨∂V/∂x⟩ — classical equations for expectation values.",
        "Probability current j = (ħ/m) Im(ψ*∇ψ) satisfies continuity with |ψ|²."
      ],
      formulas: [
        { n: "Canonical commutator", f: "[x̂, p̂] = iħ", note: "p̂ = −iħ ∂/∂x" },
        { n: "Uncertainty (general)", f: "ΔA·ΔB ≥ ½|⟨[Â,B̂]⟩|", note: "" },
        { n: "Expectation value", f: "⟨Â⟩ = ⟨ψ|Â|ψ⟩ = ∫ψ*Âψ dx", note: "" },
        { n: "Time evolution of ⟨A⟩", f: "d⟨A⟩/dt = (i/ħ)⟨[Ĥ,Â]⟩ + ⟨∂Â/∂t⟩", note: "[Ĥ,Â]=0 ⇒ conserved" }
      ]
    },
    {
      t: "One-Dimensional Potentials",
      pts: [
        "Infinite well (width L): Eₙ = n²π²ħ²/2mL², nodes = n−1, no zero-energy state.",
        "Finite well: always at least one bound state in 1D; finite number of levels.",
        "Step/barrier: reflection even when E > V₀; tunnelling when E < V₀ with T ≈ e^{−2κa}, κ = √(2m(V₀−E))/ħ.",
        "Delta potential −αδ(x): exactly one bound state, E = −mα²/2ħ².",
        "Parity: symmetric V(x) ⇒ eigenstates alternate even/odd; ground state has no nodes."
      ],
      formulas: [
        { n: "Infinite square well", f: "Eₙ = n²π²ħ²/(2mL²) ;  ψₙ = √(2/L) sin(nπx/L)", note: "" },
        { n: "Tunnelling probability", f: "T ≈ e^{−2κa},  κ = √(2m(V₀−E))/ħ", note: "basis of α-decay, STM" },
        { n: "Delta-well bound state", f: "E = −mα²/2ħ²", note: "unique bound state" }
      ]
    },
    {
      t: "Harmonic Oscillator",
      pts: [
        "Eₙ = (n + ½)ħω — evenly spaced ladder; zero-point energy ħω/2.",
        "Ladder operators: a|n⟩ = √n|n−1⟩, a†|n⟩ = √(n+1)|n+1⟩, H = ħω(a†a + ½).",
        "⟨x⟩ = ⟨p⟩ = 0 in |n⟩; ⟨x²⟩ = (n+½)ħ/mω; virial: ⟨T⟩ = ⟨V⟩ = E/2.",
        "Coherent states (eigenstates of a) are minimum-uncertainty wavepackets that oscillate classically.",
        "3D isotropic oscillator: E = (n + 3/2)ħω, degeneracy (n+1)(n+2)/2."
      ],
      formulas: [
        { n: "Energy levels", f: "Eₙ = (n + ½)ħω", note: "" },
        { n: "Ladder algebra", f: "[a, a†] = 1 ;  x = √(ħ/2mω)(a+a†)", note: "" },
        { n: "Matrix elements", f: "⟨n|x|n±1⟩ ≠ 0 only", note: "selection rule Δn = ±1 for dipole" }
      ]
    },
    {
      t: "Angular Momentum, Spin & Hydrogen",
      pts: [
        "L²|l,m⟩ = l(l+1)ħ²|l,m⟩; L_z|l,m⟩ = mħ|l,m⟩; m = −l…+l (2l+1 values).",
        "Spin-½: any component measures ±ħ/2; Pauli matrices represent S = ħσ/2.",
        "Addition: j = |j₁−j₂| … j₁+j₂. Two spin-½: singlet (S=0, antisym) + triplet (S=1, sym).",
        "Hydrogen: Eₙ = −13.6/n² eV, degeneracy n² (2n² with spin). Bohr radius a₀ = 0.529 Å.",
        "⟨r⟩ for ground state = 3a₀/2; most probable r = a₀.",
        "Selection rules (E1): Δl = ±1, Δm = 0,±1."
      ],
      formulas: [
        { n: "Angular momentum algebra", f: "[Lₓ, L_y] = iħL_z (cyclic)", note: "[L², Lᵢ] = 0" },
        { n: "Hydrogen energies", f: "Eₙ = −13.6 eV/n² = −me⁴/(2ħ²n²)·(1/4πε₀)²", note: "degeneracy n²" },
        { n: "Ladder for L", f: "L±|l,m⟩ = ħ√(l(l+1) − m(m±1)) |l,m±1⟩", note: "" },
        { n: "Bohr radius", f: "a₀ = 4πε₀ħ²/me² ≈ 0.529 Å", note: "rₙ = n²a₀" }
      ]
    },
    {
      t: "Approximation Methods",
      pts: [
        "1st-order perturbation: E⁽¹⁾ = ⟨n|H′|n⟩ — just the expectation value in the unperturbed state.",
        "2nd order: E⁽²⁾ = Σ |⟨m|H′|n⟩|²/(Eₙ−Eₘ); always lowers the ground state.",
        "Degenerate case: diagonalise H′ within the degenerate subspace first.",
        "Variational principle: ⟨H⟩ in any trial state ≥ E_ground — best for ground-state estimates.",
        "WKB: bound states via ∮p dx = (n+½)h; tunnelling T ≈ exp(−2∫κ dx).",
        "Fermi's golden rule: transition rate = (2π/ħ)|⟨f|H′|i⟩|² ρ(E_f)."
      ],
      formulas: [
        { n: "Perturbation corrections", f: "E⁽¹⁾ = ⟨n|H′|n⟩ ;  E⁽²⁾ = Σ_{m≠n} |H′ₘₙ|²/(Eₙ−Eₘ)", note: "" },
        { n: "Variational bound", f: "E₀ ≤ ⟨ψ_trial|H|ψ_trial⟩", note: "" },
        { n: "Fermi golden rule", f: "Γ = (2π/ħ) |⟨f|H′|i⟩|² ρ(E_f)", note: "" }
      ]
    },
    {
      t: "Identical Particles",
      pts: [
        "Bosons (integer spin): symmetric total wavefunction. Fermions (half-integer): antisymmetric ⇒ Pauli exclusion.",
        "Total ψ = (space)×(spin): for two electrons, symmetric space ⇒ singlet spin, antisymmetric space ⇒ triplet.",
        "Exchange 'force': fermions avoid each other (higher energy), bosons bunch.",
        "N fermions in a well fill levels pairwise from the bottom (Fermi sea)."
      ],
      formulas: [
        { n: "Slater determinant", f: "ψ = (1/√N!) det[φᵢ(xⱼ)]", note: "antisymmetrises automatically" },
        { n: "Two-particle symmetrisation", f: "ψ± = [φₐ(1)φ_b(2) ± φ_b(1)φₐ(2)]/√2", note: "+ boson, − fermion" }
      ]
    }
  ],
  graphs: [
    { cap: "Infinite well eigenfunctions — n-th state has n−1 nodes",
      svg: "<svg viewBox='0 0 280 150' xmlns='http://www.w3.org/2000/svg'><path d='M40 15 V135 M240 15 V135 M40 135 H240' stroke='var(--muted)' stroke-width='1.5' fill='none'/><path d='M40 115 C 90 55 190 55 240 115' stroke='#06b6d4' stroke-width='2.5' fill='none'/><path d='M40 75 C 75 35 105 35 140 75 C 175 115 205 115 240 75' stroke='#8b5cf6' stroke-width='2.5' fill='none'/><text x='246' y='118' fill='#06b6d4' font-size='10'>n=1</text><text x='246' y='78' fill='#8b5cf6' font-size='10'>n=2</text></svg>" },
    { cap: "Quantum tunnelling — exponential decay inside the barrier",
      svg: "<svg viewBox='0 0 280 150' xmlns='http://www.w3.org/2000/svg'><rect x='120' y='30' width='50' height='105' fill='rgba(124,108,255,.15)' stroke='var(--muted)' stroke-width='1'/><path d='M15 80 q 13 -25 26 0 t 26 0 t 26 0 t 26 0' stroke='#06b6d4' stroke-width='2.5' fill='none'/><path d='M120 80 C 140 92 155 98 170 100' stroke='#ff5d7a' stroke-width='2.5' fill='none'/><path d='M170 100 q 11 -11 22 0 t 22 0 t 22 0 t 22 0' stroke='#2fd08c' stroke-width='2.2' fill='none'/><text x='125' y='24' fill='var(--muted)' font-size='10'>V₀ &gt; E</text></svg>" }
  ]
},

/* ───────────────────────── UNIT 5 : THERMODYNAMICS & STATISTICAL PHYSICS ───────────────────────── */
{
  id: 5, code: "V", name: "Thermodynamics & Statistical Physics", icon: "🔥", color: "#ef4444",
  about: "Laws of thermodynamics, potentials & Maxwell relations, ensembles, partition functions and quantum statistics. Partition-function questions are near-guaranteed every year.",
  topics: [
    {
      t: "Laws & Thermodynamic Potentials",
      pts: [
        "First law: dU = δQ − δW. Second law: dS ≥ δQ/T (equality for reversible).",
        "Carnot efficiency η = 1 − T_c/T_h is the maximum between two reservoirs — engine-independent.",
        "Potentials: U(S,V), H = U+PV (S,P), F = U−TS (T,V), G = H−TS (T,P). Spontaneity at constant T,P: ΔG < 0.",
        "Legendre transforms connect them; each is minimised at equilibrium under its natural variables.",
        "Third law: S → 0 as T → 0 (perfect crystal); heat capacities vanish at T = 0."
      ],
      formulas: [
        { n: "Carnot efficiency / COP", f: "η = 1 − T_c/T_h ;  COP_fridge = T_c/(T_h−T_c)", note: "temperatures in kelvin!" },
        { n: "Fundamental relations", f: "dU = TdS − PdV ;  dG = −SdT + VdP", note: "" },
        { n: "Adiabatic ideal gas", f: "PV^γ = const ;  TV^{γ−1} = const", note: "γ = 5/3 mono, 7/5 diatomic" },
        { n: "Entropy of ideal gas", f: "ΔS = nCᵥln(T₂/T₁) + nR ln(V₂/V₁)", note: "mixing two different gases: 2nR ln2" }
      ]
    },
    {
      t: "Maxwell Relations & Response Functions",
      pts: [
        "Read Maxwell relations off the potentials: e.g. from dF: (∂S/∂V)_T = (∂P/∂T)_V.",
        "Cₚ − Cᵥ = TVα²/κ_T (= nR for ideal gas); Cₚ > Cᵥ always.",
        "Joule–Thomson: cooling below inversion temperature; ideal gas shows no JT effect.",
        "Clausius–Clapeyron governs phase boundaries: dP/dT = L/TΔV."
      ],
      formulas: [
        { n: "Maxwell relation (from F)", f: "(∂S/∂V)_T = (∂P/∂T)_V", note: "others from U, H, G analogously" },
        { n: "Clausius–Clapeyron", f: "dP/dT = L / (T ΔV)", note: "ice: ΔV<0 ⇒ slope negative" },
        { n: "Cp − Cv", f: "Cₚ − Cᵥ = TVα²/κ_T", note: "= nR ideal gas" }
      ]
    },
    {
      t: "Kinetic Theory",
      pts: [
        "Maxwell speeds: v_p = √(2kT/m) < v̄ = √(8kT/πm) < v_rms = √(3kT/m) — ratio √2 : √(8/π) : √3.",
        "Equipartition: ½kT per quadratic degree of freedom. Diatomic at room T: 5/2 kT (3 trans + 2 rot).",
        "Mean free path λ = 1/(√2 nσ); independent of T at constant volume.",
        "Effusion rate ∝ 1/√m (Graham's law)."
      ],
      formulas: [
        { n: "Maxwell speed distribution", f: "f(v) ∝ v² e^{−mv²/2kT}", note: "" },
        { n: "Characteristic speeds", f: "v_p=√(2kT/m), v̄=√(8kT/πm), v_rms=√(3kT/m)", note: "" },
        { n: "Mean free path", f: "λ = kT/(√2 π d² P)", note: "" }
      ]
    },
    {
      t: "Ensembles & Partition Functions",
      pts: [
        "Microcanonical (E fixed): S = k ln Ω. Canonical (T fixed): Z = Σ e^{−βE}. Grand canonical: μ also exchanged.",
        "Everything from Z: F = −kT ln Z, U = −∂lnZ/∂β, S = ∂(kT lnZ)/∂T, P = kT ∂lnZ/∂V.",
        "Two-level system (0, ε): Z = 1 + e^{−βε}; C shows Schottky anomaly peak.",
        "N distinguishable systems: Z_N = Z₁ᴺ; indistinguishable (classical): Z₁ᴺ/N! (fixes Gibbs paradox).",
        "Quantum SHO: Z = 1/(2sinh(βħω/2)); U → kT at high T (classical limit)."
      ],
      formulas: [
        { n: "Boltzmann entropy", f: "S = k ln Ω", note: "" },
        { n: "Canonical partition function", f: "Z = Σᵢ e^{−Eᵢ/kT} ;  F = −kT ln Z", note: "" },
        { n: "Two-level mean energy", f: "⟨E⟩ = ε/(e^{βε} + 1)", note: "→ ε/2 as T→∞" },
        { n: "Classical ideal gas Z", f: "Z₁ = V/λ³_T,  λ_T = h/√(2πmkT)", note: "thermal de Broglie wavelength" }
      ]
    },
    {
      t: "Quantum Statistics",
      pts: [
        "Fermi–Dirac: n(ε) = 1/(e^{β(ε−μ)}+1); at T=0 a sharp step at ε_F.",
        "Bose–Einstein: n(ε) = 1/(e^{β(ε−μ)}−1); μ ≤ ε_min; condensation below T_c in 3D.",
        "Electron gas: E_F = (ħ²/2m)(3π²n)^{2/3}; ⟨E⟩ = 3E_F/5 at T=0; C_el ∝ T.",
        "Photons: μ = 0; u ∝ T⁴ (Stefan–Boltzmann); peak λ_max T = const (Wien).",
        "Phonons (Debye): C ∝ T³ at low T, → 3Nk (Dulong–Petit) at high T.",
        "Classical limit: both → Maxwell–Boltzmann when e^{β(ε−μ)} ≫ 1."
      ],
      formulas: [
        { n: "FD / BE distributions", f: "n(ε) = 1/[e^{(ε−μ)/kT} ± 1]", note: "+ fermions, − bosons" },
        { n: "Fermi energy", f: "E_F = (ħ²/2m)(3π²n)^{2/3}", note: "T_F ~ 10⁴–10⁵ K in metals" },
        { n: "Stefan–Boltzmann / Wien", f: "u = aT⁴, P = σT⁴ ;  λ_max T = 2.898×10⁻³ m·K", note: "" },
        { n: "BEC critical temperature", f: "T_c ∝ n^{2/3}/m", note: "n λ_T³ ≈ 2.612 at onset" }
      ]
    }
  ],
  graphs: [
    { cap: "Maxwell–Boltzmann speed distribution — broadens & shifts right with T",
      svg: "<svg viewBox='0 0 280 150' xmlns='http://www.w3.org/2000/svg'><path d='M25 10 V130 H270' stroke='var(--muted)' stroke-width='1' fill='none'/><path d='M25 130 C 55 130 60 35 85 35 C 115 35 140 120 240 128' stroke='#ef4444' stroke-width='2.5' fill='none'/><path d='M25 130 C 70 130 85 70 120 70 C 165 70 200 122 265 127' stroke='#34d2ff' stroke-width='2.5' fill='none' stroke-dasharray='5 4'/><text x='70' y='28' fill='#ef4444' font-size='10'>low T</text><text x='140' y='62' fill='#34d2ff' font-size='10'>high T</text><text x='250' y='144' fill='var(--muted)' font-size='10'>v</text></svg>" },
    { cap: "Fermi–Dirac distribution — step at ε_F smears as T rises",
      svg: "<svg viewBox='0 0 280 150' xmlns='http://www.w3.org/2000/svg'><path d='M25 10 V130 H270' stroke='var(--muted)' stroke-width='1' fill='none'/><path d='M25 30 H135 V128 H265' stroke='#ef4444' stroke-width='2.5' fill='none'/><path d='M25 30 C 95 30 115 32 135 79 C 155 126 175 128 265 128' stroke='#34d2ff' stroke-width='2.5' fill='none' stroke-dasharray='5 4'/><text x='128' y='145' fill='var(--muted)' font-size='10'>ε_F</text><text x='40' y='24' fill='var(--muted)' font-size='10'>n(ε)=1</text><text x='180' y='60' fill='#34d2ff' font-size='10'>T &gt; 0</text></svg>" }
  ]
},

/* ───────────────────────── UNIT 6 : ELECTRONICS & EXPERIMENTAL METHODS ───────────────────────── */
{
  id: 6, code: "VI", name: "Electronics & Experimental Methods", icon: "🔌", color: "#22c55e",
  about: "Semiconductor devices, op-amps, digital logic, oscillators/filters and error analysis. Op-amp and logic-gate questions are formula-plug — bank these marks.",
  topics: [
    {
      t: "Semiconductor Devices",
      pts: [
        "Diode: I = I₀(e^{V/ηV_T} − 1), V_T = kT/q ≈ 26 mV at 300 K.",
        "Zener: operates in reverse breakdown — voltage regulation.",
        "BJT active region: emitter-base forward, collector-base reverse biased; I_C = βI_B; α = β/(β+1).",
        "MOSFET: voltage-controlled; saturation drain current ∝ (V_GS − V_T)².",
        "Half-wave rectifier ripple ~ f; full-wave ~ 2f; bridge needs no centre-tap. Efficiency: 40.6% HW, 81.2% FW."
      ],
      formulas: [
        { n: "Diode equation", f: "I = I₀(e^{V/ηV_T} − 1)", note: "V_T = kT/q ≈ 26 mV @ 300 K" },
        { n: "BJT relations", f: "I_E = I_C + I_B ;  β = I_C/I_B ;  α = I_C/I_E", note: "β = α/(1−α)" },
        { n: "Ripple factor", f: "HW: r = 1.21 ;  FW: r = 0.48", note: "with C filter: r = 1/(4√3 f C R_L) for FW" }
      ]
    },
    {
      t: "Operational Amplifiers",
      pts: [
        "Golden rules (negative feedback): no current into inputs; V₊ = V₋ (virtual short).",
        "Inverting gain = −R_f/R_in (virtual ground at inverting input); non-inverting gain = 1 + R_f/R_g.",
        "Integrator: R in, C in feedback (output ∝ −∫V dt). Differentiator: C in, R in feedback.",
        "Summing amplifier adds weighted inputs; difference amp subtracts.",
        "Comparator (no feedback) rails to ±V_sat; Schmitt trigger adds hysteresis via positive feedback.",
        "Gain–bandwidth product is constant: more gain ⇒ less bandwidth."
      ],
      formulas: [
        { n: "Inverting / Non-inverting", f: "A = −R_f/R_in ;  A = 1 + R_f/R_g", note: "" },
        { n: "Integrator output", f: "V_out = −(1/RC) ∫V_in dt", note: "" },
        { n: "Slew rate limit", f: "f_max = SR/(2πV_peak)", note: "" }
      ]
    },
    {
      t: "Digital Electronics",
      pts: [
        "NAND and NOR are universal gates — any logic function from either alone.",
        "De Morgan: (A·B)′ = A′+B′ ;  (A+B)′ = A′·B′.",
        "XOR: output 1 for odd number of 1-inputs; XOR with 1 inverts a bit.",
        "Flip-flops: SR (forbidden 11), JK (toggles at 11), D (data latch), T (toggle). n flip-flops → mod-2ⁿ counter.",
        "Binary/hex conversions and 2's complement arithmetic are free marks — practise until instant.",
        "K-maps minimise Boolean expressions; group in powers of 2."
      ],
      formulas: [
        { n: "De Morgan's laws", f: "(AB)′ = A′+B′ ;  (A+B)′ = A′B′", note: "" },
        { n: "XOR identity", f: "A⊕B = AB′ + A′B", note: "A⊕A = 0, A⊕0 = A" },
        { n: "Counter states", f: "n flip-flops → 2ⁿ states", note: "decade counter uses 4 FFs, resets at 10" }
      ]
    },
    {
      t: "Filters, Oscillators & AC Circuits",
      pts: [
        "RC low-pass cutoff f_c = 1/2πRC (−3 dB point, gain 1/√2, phase −45°).",
        "Series RLC resonance: f₀ = 1/2π√(LC); at resonance Z = R (minimum), current max; Q = ω₀L/R.",
        "Barkhausen criterion for oscillation: loop gain = 1, loop phase = 0/360°.",
        "Wien bridge (RC) for audio frequencies: f = 1/2πRC; needs amp gain 3.",
        "Impedances: Z_L = jωL, Z_C = 1/jωC; power factor cosφ = R/|Z|."
      ],
      formulas: [
        { n: "RC cutoff / RLC resonance", f: "f_c = 1/2πRC ;  f₀ = 1/2π√(LC)", note: "" },
        { n: "Quality factor (series RLC)", f: "Q = ω₀L/R = (1/R)√(L/C)", note: "bandwidth Δf = f₀/Q" },
        { n: "Wien bridge frequency", f: "f = 1/2πRC", note: "gain must be ≥ 3" }
      ]
    },
    {
      t: "Measurements & Error Analysis",
      pts: [
        "Random errors shrink as 1/√N with repeated measurements; systematic errors don't.",
        "Add independent errors in quadrature: δz = √(δx² + δy²) for z = x ± y.",
        "For z = xᵃyᵇ: δz/z = √[(a δx/x)² + (b δy/y)²].",
        "Least count = smallest measurable division; vernier LC = 1 MSD − 1 VSD.",
        "χ² tests goodness of fit; reduced χ² ≈ 1 means model consistent with errors."
      ],
      formulas: [
        { n: "Standard error of mean", f: "σ_mean = σ/√N", note: "" },
        { n: "Quadrature combination", f: "δf² = (∂f/∂x)²δx² + (∂f/∂y)²δy²", note: "" },
        { n: "Least-squares slope", f: "m = [NΣxy − ΣxΣy]/[NΣx² − (Σx)²]", note: "" }
      ]
    }
  ],
  graphs: [
    { cap: "Diode I–V characteristic — exponential forward, breakdown in reverse",
      svg: "<svg viewBox='0 0 280 150' xmlns='http://www.w3.org/2000/svg'><path d='M20 75 H260 M140 15 V140' stroke='var(--muted)' stroke-width='1' fill='none'/><path d='M140 75 C 175 75 185 72 195 55 C 203 40 208 25 212 18' stroke='#22c55e' stroke-width='2.5' fill='none'/><path d='M140 75 H60 C 55 75 52 78 50 90 L 45 125' stroke='#ff5d7a' stroke-width='2.5' fill='none'/><text x='198' y='30' fill='#22c55e' font-size='10'>forward</text><text x='34' y='118' fill='#ff5d7a' font-size='10'>breakdown</text><text x='250' y='70' fill='var(--muted)' font-size='10'>V</text><text x='146' y='24' fill='var(--muted)' font-size='10'>I</text></svg>" },
    { cap: "RLC series resonance — current peaks at f₀, width set by Q",
      svg: "<svg viewBox='0 0 280 150' xmlns='http://www.w3.org/2000/svg'><path d='M25 10 V130 H270' stroke='var(--muted)' stroke-width='1' fill='none'/><path d='M30 125 C 90 118 120 22 145 22 C 170 22 200 118 265 125' stroke='#22c55e' stroke-width='2.5' fill='none'/><path d='M145 22 V130' stroke='var(--muted)' stroke-width='.7' stroke-dasharray='4 4'/><text x='138' y='145' fill='var(--muted)' font-size='10'>f₀</text><text x='30' y='22' fill='var(--muted)' font-size='10'>I</text></svg>" }
  ]
},

/* ───────────────────────── UNIT 7 : ATOMIC & MOLECULAR PHYSICS ───────────────────────── */
{
  id: 7, code: "VII", name: "Atomic & Molecular Physics", icon: "💡", color: "#a855f7",
  about: "Fine structure, coupling schemes & term symbols, Zeeman/Stark effects, rotational–vibrational & Raman spectroscopy, and lasers. Term-symbol and spectra-spacing questions recur constantly.",
  topics: [
    {
      t: "Hydrogen Fine Structure & Corrections",
      pts: [
        "Fine structure (relativistic + spin–orbit) splits levels by α² ~ 10⁻⁴; states of same n,j stay degenerate.",
        "Order of scales: gross (eV) ≫ fine structure (10⁻⁴ eV) ≫ Lamb shift ≫ hyperfine (10⁻⁶ eV).",
        "Hyperfine: proton–electron spin coupling → 21 cm line of hydrogen (radio astronomy).",
        "Spin–orbit energy ∝ ⟨L·S⟩ = [j(j+1) − l(l+1) − s(s+1)]ħ²/2."
      ],
      formulas: [
        { n: "Fine structure constant", f: "α = e²/4πε₀ħc ≈ 1/137", note: "v₁/c = α in Bohr model" },
        { n: "Spin–orbit coupling", f: "⟨L·S⟩ = ħ²[j(j+1) − l(l+1) − s(s+1)]/2", note: "" },
        { n: "Rydberg formula", f: "1/λ = R(1/n₁² − 1/n₂²)", note: "R = 1.097×10⁷ m⁻¹; Lyman UV, Balmer visible" }
      ]
    },
    {
      t: "Coupling Schemes & Term Symbols",
      pts: [
        "Term symbol ²ˢ⁺¹L_J. LS coupling for light atoms; jj for heavy.",
        "Hund's rules (in order): maximise S, then maximise L, then J = |L−S| for ≤ half-filled shell, J = L+S beyond.",
        "Filled shells contribute nothing: term of closed shell is ¹S₀.",
        "Landé g-factor: g_J = 1 + [J(J+1)+S(S+1)−L(L+1)] / [2J(J+1)].",
        "Example: sodium ground state ²S₁/₂; carbon (p²) ground term ³P₀."
      ],
      formulas: [
        { n: "Term symbol", f: "²ˢ⁺¹L_J", note: "multiplicity 2S+1; L = S,P,D,F…" },
        { n: "Landé g-factor", f: "g_J = 1 + [J(J+1)+S(S+1)−L(L+1)]/[2J(J+1)]", note: "" },
        { n: "Magnetic moment", f: "μ = g_J √(J(J+1)) μ_B", note: "μ_B = eħ/2m = 5.79×10⁻⁵ eV/T" }
      ]
    },
    {
      t: "Zeeman & Stark Effects",
      pts: [
        "Normal Zeeman (S=0): triplet, splitting μ_B B. Anomalous: g_J-dependent, more lines.",
        "Weak field: split by m_J g_J μ_B B. Strong field (Paschen–Back): L,S decouple, split by (m_L + 2m_S)μ_B B.",
        "Stark: linear in hydrogen (degenerate l), quadratic for non-degenerate atoms.",
        "Selection rules: Δm_J = 0 (π, polarized ∥ B) or ±1 (σ, ⊥ B)."
      ],
      formulas: [
        { n: "Zeeman shift", f: "ΔE = g_J m_J μ_B B", note: "normal Zeeman: ΔE = m_L μ_B B" },
        { n: "Doppler broadening", f: "Δλ/λ = √(8kT ln2/mc²)", note: "∝ √T, reduced in cold atoms" }
      ]
    },
    {
      t: "Rotational & Vibrational Spectra",
      pts: [
        "Rigid rotor: E_J = BJ(J+1), B = ħ²/2I. Absorption lines equally spaced by 2B.",
        "ΔJ = ±1 for pure rotation (molecule needs permanent dipole: HCl yes, N₂ no).",
        "Vibration: E_v = (v+½)ħω; anharmonicity narrows spacing at high v; overtones appear.",
        "Rot–vib band: P branch (ΔJ=−1) and R branch (ΔJ=+1) with gap at band origin (Q missing for Σ states).",
        "Isotope effect: ω ∝ 1/√μ — heavier isotope, lower frequency; B ∝ 1/μ too."
      ],
      formulas: [
        { n: "Rotational levels", f: "E_J = BJ(J+1),  B = ħ²/2I", note: "line spacing 2B; population peak J ≈ √(kT/2B) − ½" },
        { n: "Vibrational levels", f: "E_v = (v+½)ħω,  ω = √(k/μ)", note: "μ = reduced mass" },
        { n: "Rot-vib line positions", f: "ν = ν₀ ± 2Bm", note: "R: m = J+1; P: m = J" }
      ]
    },
    {
      t: "Raman Spectroscopy & Lasers",
      pts: [
        "Raman: inelastic scattering; Stokes (lower ν) stronger than anti-Stokes (needs excited initial state).",
        "Raman selection rule ΔJ = 0, ±2 (rotational); needs anisotropic polarisability — works for N₂, O₂ (IR-inactive!).",
        "Mutual exclusion: for centro-symmetric molecules, IR-active ⇔ Raman-inactive and vice versa.",
        "Laser needs population inversion — impossible in a true 2-level system; use 3-level (ruby) or 4-level (He-Ne, Nd:YAG).",
        "Einstein coefficients: A/B ∝ ν³ — spontaneous emission dominates at high frequency (why X-ray lasers are hard).",
        "4-level lasers have lower threshold than 3-level (lower level empties fast)."
      ],
      formulas: [
        { n: "Raman shift", f: "Δν = ν_incident − ν_scattered", note: "characteristic of molecule, not source" },
        { n: "Einstein relations", f: "A₂₁/B₂₁ = 8πhν³/c³ ;  B₁₂ = B₂₁", note: "" },
        { n: "Rotational Raman spacing", f: "first line 6B, then 4B apart", note: "ΔJ = ±2" }
      ]
    }
  ],
  graphs: [
    { cap: "Rot–vib band: P & R branches with missing Q gap at origin",
      svg: "<svg viewBox='0 0 280 150' xmlns='http://www.w3.org/2000/svg'><path d='M20 130 H260' stroke='var(--muted)' stroke-width='1'/><g stroke='#a855f7' stroke-width='3'><line x1='55' y1='130' x2='55' y2='95'/><line x1='72' y1='130' x2='72' y2='78'/><line x1='89' y1='130' x2='89' y2='62'/><line x1='106' y1='130' x2='106' y2='75'/><line x1='123' y1='130' x2='123' y2='97'/></g><g stroke='#34d2ff' stroke-width='3'><line x1='157' y1='130' x2='157' y2='92'/><line x1='174' y1='130' x2='174' y2='60'/><line x1='191' y1='130' x2='191' y2='72'/><line x1='208' y1='130' x2='208' y2='88'/><line x1='225' y1='130' x2='225' y2='105'/></g><text x='80' y='45' fill='#a855f7' font-size='10'>P branch</text><text x='170' y='45' fill='#34d2ff' font-size='10'>R branch</text><text x='131' y='145' fill='var(--muted)' font-size='9'>ν₀</text></svg>" }
  ]
},

/* ───────────────────────── UNIT 8 : CONDENSED MATTER PHYSICS ───────────────────────── */
{
  id: 8, code: "VIII", name: "Condensed Matter Physics", icon: "🧊", color: "#3b82f6",
  about: "Crystal structure, lattice dynamics, electrons in solids, semiconductors, magnetism and superconductivity. Bragg's law, packing fractions and band-theory basics are guaranteed marks.",
  topics: [
    {
      t: "Crystal Structure & Diffraction",
      pts: [
        "Packing fractions: sc 52% (0.524), bcc 68% (0.680), fcc/hcp 74% (0.740) — fcc & hcp are closest packing.",
        "Coordination numbers: sc 6, bcc 8, fcc 12. Atoms per conventional cell: sc 1, bcc 2, fcc 4.",
        "Bragg: 2d sinθ = nλ. Interplanar d = a/√(h²+k²+l²) for cubic.",
        "Reciprocal lattice: fcc ↔ bcc (each other's reciprocal). Brillouin zone = Wigner–Seitz cell of reciprocal lattice.",
        "Structure factor kills reflections: bcc needs h+k+l even; fcc needs h,k,l all even or all odd.",
        "Miller indices: intercepts → reciprocals → clear fractions."
      ],
      formulas: [
        { n: "Bragg's law", f: "2d sinθ = nλ", note: "" },
        { n: "Cubic interplanar spacing", f: "d_hkl = a/√(h²+k²+l²)", note: "" },
        { n: "Packing fractions", f: "sc: π/6 ;  bcc: √3π/8 ;  fcc: √2π/6", note: "0.52 / 0.68 / 0.74" }
      ]
    },
    {
      t: "Lattice Vibrations & Thermal Properties",
      pts: [
        "Monatomic chain: ω = 2√(K/m)|sin(ka/2)| — acoustic branch only; ω → 0 as k → 0.",
        "Diatomic chain adds optical branch with gap; optical modes: atoms move opposite.",
        "Debye model: C ∝ T³ at low T; Einstein model fails at low T (exponential).",
        "Dulong–Petit: C → 3Nk = 3R per mole at high T.",
        "Phonons are bosons; umklapp scattering limits thermal conductivity."
      ],
      formulas: [
        { n: "Monatomic chain dispersion", f: "ω = 2√(K/m) |sin(ka/2)|", note: "v_sound = a√(K/m) as k→0" },
        { n: "Debye heat capacity", f: "C ∝ (T/θ_D)³ for T ≪ θ_D", note: "θ_D = ħω_D/k" }
      ]
    },
    {
      t: "Free Electrons & Band Theory",
      pts: [
        "Free electron gas: E_F = (ħ²/2m)(3π²n)^{2/3}; DOS g(E) ∝ √E in 3D (constant in 2D, 1/√E in 1D).",
        "Electronic heat capacity linear in T: C_el = γT — dominates over phonon T³ at very low T.",
        "Bands from periodic potential (Bloch theorem: ψ = e^{ikr}u(r)). Gaps open at Brillouin-zone boundaries.",
        "Filled band conducts nothing. Metal: partially filled band. Insulator/semiconductor: filled valence + gap.",
        "Effective mass m* = ħ²/(d²E/dk²) — negative near band top ⇒ holes.",
        "Hall coefficient R_H = −1/ne (electrons), +1/pe (holes) — sign reveals carrier type."
      ],
      formulas: [
        { n: "Density of states (3D)", f: "g(E) = (V/2π²)(2m/ħ²)^{3/2} √E", note: "" },
        { n: "Electronic specific heat", f: "C_el = (π²/2) Nk (T/T_F)", note: "linear in T" },
        { n: "Hall coefficient", f: "R_H = 1/(nq)", note: "measures carrier density & sign" },
        { n: "Effective mass", f: "m* = ħ² / (d²E/dk²)", note: "" }
      ]
    },
    {
      t: "Semiconductors",
      pts: [
        "Intrinsic: n = p = nᵢ ∝ T^{3/2} e^{−E_g/2kT}; conductivity rises with T (opposite of metals).",
        "Doping: donors (P, As) → n-type, E_F moves toward conduction band; acceptors (B) → p-type.",
        "Law of mass action: np = nᵢ² holds doped or not (in equilibrium).",
        "p–n junction: built-in potential, depletion width ∝ √(V_bi ± V); forward bias shrinks barrier.",
        "Direct gap (GaAs) → LEDs/lasers; indirect (Si, Ge) needs phonon assistance.",
        "Si gap 1.12 eV, Ge 0.67 eV, GaAs 1.42 eV at 300 K."
      ],
      formulas: [
        { n: "Intrinsic carrier density", f: "nᵢ ∝ T^{3/2} e^{−E_g/2kT}", note: "" },
        { n: "Mass action law", f: "np = nᵢ²", note: "" },
        { n: "Conductivity", f: "σ = e(nμₙ + pμₚ)", note: "μ = mobility" }
      ]
    },
    {
      t: "Magnetism & Superconductivity",
      pts: [
        "Diamagnetism: universal, tiny, negative χ. Paramagnetism: unpaired spins, χ = C/T (Curie).",
        "Ferromagnet below T_C: spontaneous magnetisation; above: χ = C/(T−θ) (Curie–Weiss). Antiferro: peak at Néel temperature.",
        "Superconductor: R = 0 AND perfect diamagnet (Meissner: expels B — not just zero resistance).",
        "Type I: single critical field. Type II: vortex state between H_c1 and H_c2 (all high-T_c are type II).",
        "BCS: electron pairs (Cooper pairs) via phonons; gap Δ ≈ 1.76 kT_c; isotope effect T_c ∝ M^{−1/2}.",
        "Flux quantisation: Φ₀ = h/2e — the 2e is evidence for pairing. Josephson junctions → SQUIDs."
      ],
      formulas: [
        { n: "Curie & Curie–Weiss law", f: "χ = C/T ;  χ = C/(T−θ)", note: "" },
        { n: "Critical field", f: "H_c(T) = H_c(0)[1 − (T/T_c)²]", note: "" },
        { n: "Flux quantum", f: "Φ₀ = h/2e = 2.07×10⁻¹⁵ Wb", note: "" },
        { n: "London penetration depth", f: "λ_L = √(m/μ₀nₛe²)", note: "B decays as e^{−x/λ}" }
      ]
    }
  ],
  graphs: [
    { cap: "Phonon dispersion: acoustic & optical branches with gap",
      svg: "<svg viewBox='0 0 280 150' xmlns='http://www.w3.org/2000/svg'><path d='M30 10 V130 H260' stroke='var(--muted)' stroke-width='1' fill='none'/><path d='M30 130 C 100 95 180 70 245 65' stroke='#3b82f6' stroke-width='2.5' fill='none'/><path d='M30 30 C 100 33 180 42 245 48' stroke='#a855f7' stroke-width='2.5' fill='none'/><text x='150' y='105' fill='#3b82f6' font-size='10'>acoustic</text><text x='150' y='28' fill='#a855f7' font-size='10'>optical</text><text x='248' y='143' fill='var(--muted)' font-size='10'>k→π/a</text></svg>" },
    { cap: "Resistivity vs T: metal, semiconductor & superconductor",
      svg: "<svg viewBox='0 0 280 150' xmlns='http://www.w3.org/2000/svg'><path d='M30 10 V130 H260' stroke='var(--muted)' stroke-width='1' fill='none'/><path d='M35 118 C 100 108 190 62 250 40' stroke='#3b82f6' stroke-width='2.5' fill='none'/><path d='M40 25 C 90 95 170 115 250 121' stroke='#f97316' stroke-width='2.5' fill='none' stroke-dasharray='5 4'/><path d='M35 128 H80 L83 96 C 130 82 200 72 250 68' stroke='#2fd08c' stroke-width='2.5' fill='none'/><text x='215' y='32' fill='#3b82f6' font-size='9'>metal</text><text x='200' y='112' fill='#f97316' font-size='9'>semiconductor</text><text x='60' y='120' fill='#2fd08c' font-size='9'>SC</text><text x='76' y='145' fill='var(--muted)' font-size='9'>T_c</text></svg>" }
  ]
},

/* ───────────────────────── UNIT 9 : NUCLEAR & PARTICLE PHYSICS ───────────────────────── */
{
  id: 9, code: "IX", name: "Nuclear & Particle Physics", icon: "☢️", color: "#ec4899",
  about: "Nuclear properties & models, radioactivity, reactions, and the particle zoo with its conservation laws. Decay-law numericals and quark-content questions are annual fixtures.",
  topics: [
    {
      t: "Nuclear Properties",
      pts: [
        "Radius R = r₀A^{1/3}, r₀ ≈ 1.2 fm ⇒ nuclear density is constant (~2×10¹⁷ kg/m³) for all nuclei.",
        "Binding energy per nucleon peaks ~8.8 MeV at ⁵⁶Fe — fusion pays below, fission pays above.",
        "Binding energy B = [Zm_p + Nm_n − M]c²; 1 u = 931.5 MeV/c².",
        "Even–even nuclei most stable (pairing); only 4 stable odd–odd nuclei exist.",
        "Deuteron: B = 2.22 MeV, only bound np state, J^P = 1⁺, no excited states, small quadrupole moment (tensor force).",
        "Magic numbers 2, 8, 20, 28, 50, 82, 126 — shell closures (spin–orbit needed to get them right)."
      ],
      formulas: [
        { n: "Nuclear radius", f: "R = r₀ A^{1/3},  r₀ ≈ 1.2 fm", note: "volume ∝ A" },
        { n: "Binding energy", f: "B = [Z m_p + N m_n − M_nucleus] c²", note: "1 u = 931.5 MeV" },
        { n: "SEMF terms", f: "B = a_vA − a_sA^{2/3} − a_c Z²/A^{1/3} − a_a(N−Z)²/A ± δ", note: "volume, surface, Coulomb, asymmetry, pairing" }
      ]
    },
    {
      t: "Radioactive Decay",
      pts: [
        "N = N₀e^{−λt}; t₁/₂ = ln2/λ; mean life τ = 1/λ = t₁/₂/ln2.",
        "Activity A = λN, in becquerel (1 Ci = 3.7×10¹⁰ Bq).",
        "α decay: quantum tunnelling through Coulomb barrier (Gamow); Geiger–Nuttall: shorter t₁/₂ ↔ higher E_α.",
        "β decay: 3-body ⇒ continuous e spectrum; neutrino postulated to save energy & angular momentum conservation.",
        "β⁻: n → p + e⁻ + ν̄; β⁺: p → n + e⁺ + ν (bound protons only); EC competes with β⁺.",
        "γ decay: EM transitions between nuclear levels; internal conversion competes.",
        "Secular equilibrium (t₁/₂ parent ≫ daughter): activities equal."
      ],
      formulas: [
        { n: "Decay law", f: "N = N₀ e^{−λt} ;  t₁/₂ = ln2/λ = 0.693/λ", note: "τ = 1.44 t₁/₂" },
        { n: "Activity", f: "A = λN = A₀e^{−λt}", note: "1 Ci = 3.7×10¹⁰ Bq" },
        { n: "Carbon dating", f: "t = (t₁/₂/ln2) · ln(A₀/A)", note: "¹⁴C: t₁/₂ = 5730 yr" }
      ]
    },
    {
      t: "Nuclear Models & Reactions",
      pts: [
        "Liquid drop → SEMF → fission energetics; shell model → magic numbers, spins & parities.",
        "Shell model ground state: odd nucleon determines J^P; parity = (−1)ˡ.",
        "Q-value: Q = (Σm_initial − Σm_final)c²; Q > 0 exothermic; threshold KE = −Q(1 + m_a/m_A) for Q < 0.",
        "Fission of ²³⁵U releases ~200 MeV; moderator thermalises neutrons (light nuclei best).",
        "Fusion needs high T against Coulomb barrier: D–T → ⁴He + n + 17.6 MeV is the easiest.",
        "Cross-section σ in barns (1 b = 10⁻²⁸ m²); rate = σφN."
      ],
      formulas: [
        { n: "Q-value", f: "Q = (m_initial − m_final)c²", note: "+ve: energy released" },
        { n: "Threshold energy", f: "E_th = −Q (m_a + m_A)/m_A", note: "for endothermic reactions" },
        { n: "D–T fusion", f: "²H + ³H → ⁴He + n + 17.6 MeV", note: "n carries 14.1 MeV" }
      ]
    },
    {
      t: "Particle Physics & Conservation Laws",
      pts: [
        "Quarks: u(+2/3), d(−1/3), s, c, b, t. Proton = uud, neutron = udd, π⁺ = ud̄, K⁺ = us̄, Λ = uds.",
        "Hadrons = baryons (qqq) + mesons (qq̄). Leptons: e, μ, τ + neutrinos — no strong interaction.",
        "Always conserved: charge, baryon number, lepton numbers (each flavour), energy-momentum.",
        "Strangeness: conserved in strong & EM, violated (ΔS = ±1) in weak — strange particles produced strongly (fast, in pairs), decay weakly (slow).",
        "Parity violated in weak interactions (Wu experiment); CP violated in kaon/B systems.",
        "Mediators: gluon (strong), γ (EM), W±/Z (weak), graviton (hypothetical). W± changes quark flavour.",
        "Typical lifetimes: strong 10⁻²³ s, EM 10⁻¹⁶ s, weak ≥10⁻¹⁰ s — lifetime reveals the decay force."
      ],
      formulas: [
        { n: "Gell-Mann–Nishijima", f: "Q = I₃ + Y/2,  Y = B + S", note: "charge from isospin & hypercharge" },
        { n: "Quark content", f: "p = uud, n = udd, π⁺ = ud̄, K⁰ = ds̄, Ω⁻ = sss", note: "" },
        { n: "Natural units", f: "ħc = 197.3 MeV·fm", note: "workhorse for estimates" }
      ]
    }
  ],
  graphs: [
    { cap: "Binding energy per nucleon — peak at Fe-56 divides fusion & fission",
      svg: "<svg viewBox='0 0 280 150' xmlns='http://www.w3.org/2000/svg'><path d='M25 10 V130 H270' stroke='var(--muted)' stroke-width='1' fill='none'/><path d='M30 125 C 45 60 60 38 90 32 C 110 28 120 27 135 28 C 180 31 230 40 262 48' stroke='#ec4899' stroke-width='2.5' fill='none'/><circle cx='103' cy='28' r='3.5' fill='#2fd08c'/><text x='95' y='18' fill='#2fd08c' font-size='10'>Fe-56</text><text x='38' y='100' fill='var(--muted)' font-size='9'>fusion→</text><text x='200' y='68' fill='var(--muted)' font-size='9'>←fission</text><text x='240' y='144' fill='var(--muted)' font-size='10'>A</text><text x='8' y='20' fill='var(--muted)' font-size='9'>B/A</text></svg>" },
    { cap: "Radioactive decay — half the sample every t₁/₂",
      svg: "<svg viewBox='0 0 280 150' xmlns='http://www.w3.org/2000/svg'><path d='M25 10 V130 H270' stroke='var(--muted)' stroke-width='1' fill='none'/><path d='M25 20 C 70 35 100 68 130 88 C 170 112 220 122 265 126' stroke='#ec4899' stroke-width='2.5' fill='none'/><path d='M25 75 H95 V130' stroke='var(--muted)' stroke-width='.8' stroke-dasharray='4 4'/><text x='88' y='143' fill='var(--muted)' font-size='9'>t½</text><text x='6' y='78' fill='var(--muted)' font-size='9'>N₀/2</text></svg>" }
  ]
}
];

/* nothing below — THEORY is consumed by app.js */
