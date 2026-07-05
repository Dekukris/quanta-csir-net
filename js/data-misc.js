/* ═══════ Quanta — Flashcards, Quotes & Shortcut Tricks ═══════ */

/* Flashcards: u = unit id, f = front (prompt), b = back (answer) */
const FLASHCARDS = [
// Mathematical Physics
{ u:1, f:"Divergence theorem", b:"∮ₛ A·da = ∫ᵥ (∇·A) dV" },
{ u:1, f:"Stokes' theorem", b:"∮ A·dl = ∫ₛ (∇×A)·da" },
{ u:1, f:"Residue theorem", b:"∮ f(z) dz = 2πi Σ Residues (poles inside contour)" },
{ u:1, f:"Cauchy–Riemann conditions", b:"uₓ = v_y  and  u_y = −vₓ" },
{ u:1, f:"Pauli matrix algebra", b:"σᵢσⱼ = δᵢⱼ I + i εᵢⱼₖ σₖ ; eigenvalues ±1" },
{ u:1, f:"Fourier transform of Gaussian e^{−ax²}", b:"√(π/a) e^{−k²/4a} — a Gaussian again" },
{ u:1, f:"Legendre orthogonality", b:"∫₋₁¹ Pₗ Pₘ dx = 2δₗₘ/(2l+1)" },
{ u:1, f:"δ(f(x)) = ?", b:"Σᵢ δ(x−xᵢ)/|f′(xᵢ)| over the roots xᵢ of f" },
{ u:1, f:"Poisson distribution — mean & variance", b:"Both equal λ:  P(k) = λᵏe^{−λ}/k!" },
{ u:1, f:"Γ(1/2) = ?", b:"√π ; and Γ(n+1) = n!" },

// Classical Mechanics
{ u:2, f:"Euler–Lagrange equation", b:"d/dt(∂L/∂q̇) − ∂L/∂q = 0" },
{ u:2, f:"Hamilton's equations", b:"q̇ = ∂H/∂p ,  ṗ = −∂H/∂q" },
{ u:2, f:"Moment of inertia: solid sphere / disc / rod (centre)", b:"2/5 MR² ; 1/2 MR² ; ML²/12" },
{ u:2, f:"Effective potential (central force)", b:"V_eff = V(r) + L²/2μr²" },
{ u:2, f:"Kepler orbit energy", b:"E = −GMm/2a (bound ellipse, a = semi-major axis)" },
{ u:2, f:"Virial theorem for V ∝ rⁿ", b:"2⟨T⟩ = n⟨V⟩ ; gravity: E = −⟨T⟩" },
{ u:2, f:"Q factor of damped oscillator", b:"Q = ω₀/2γ = ω₀/Δω" },
{ u:2, f:"Lorentz factor & energy", b:"γ = 1/√(1−β²) ;  E = γmc² ;  E² = p²c² + m²c⁴" },
{ u:2, f:"Relativistic velocity addition", b:"u′ = (u+v)/(1+uv/c²)" },
{ u:2, f:"Reduced mass", b:"μ = m₁m₂/(m₁+m₂)" },

// EM Theory
{ u:3, f:"Maxwell's equations (vacuum, differential)", b:"∇·E=ρ/ε₀ · ∇·B=0 · ∇×E=−∂B/∂t · ∇×B=μ₀J+μ₀ε₀∂E/∂t" },
{ u:3, f:"Field of infinite sheet / line charge", b:"σ/2ε₀ (uniform) ;  λ/2πε₀ρ" },
{ u:3, f:"Poynting vector & intensity", b:"S = E×B/μ₀ ;  ⟨S⟩ = ½ε₀cE₀²" },
{ u:3, f:"Skin depth", b:"δ = √(2/μσω) — smaller at high frequency" },
{ u:3, f:"Brewster angle", b:"tanθ_B = n₂/n₁ ; reflected light fully s-polarized" },
{ u:3, f:"Larmor formula", b:"P = q²a²/6πε₀c³ — radiation needs acceleration" },
{ u:3, f:"Cyclotron radius & frequency", b:"r = mv/qB ;  ω_c = qB/m" },
{ u:3, f:"Plasma frequency", b:"ωₚ² = ne²/mε₀ ; ω<ωₚ ⇒ reflection" },
{ u:3, f:"Radiation pressure (absorber / mirror)", b:"I/c  /  2I/c" },
{ u:3, f:"EM field invariants under Lorentz transformation", b:"E·B  and  E² − c²B²" },

// Quantum Mechanics
{ u:4, f:"Canonical commutator & uncertainty", b:"[x̂,p̂] = iħ ⇒ Δx Δp ≥ ħ/2" },
{ u:4, f:"Infinite well energies", b:"Eₙ = n²π²ħ²/2mL² ; ψₙ = √(2/L) sin(nπx/L)" },
{ u:4, f:"Harmonic oscillator energies", b:"Eₙ = (n+½)ħω ; zero-point ħω/2" },
{ u:4, f:"Ladder operators", b:"a|n⟩ = √n |n−1⟩ ;  a†|n⟩ = √(n+1) |n+1⟩" },
{ u:4, f:"Hydrogen energies & degeneracy", b:"Eₙ = −13.6/n² eV ; degeneracy n² (2n² with spin)" },
{ u:4, f:"L² and L_z eigenvalues", b:"l(l+1)ħ² and mħ, m = −l…+l" },
{ u:4, f:"Tunnelling probability", b:"T ≈ e^{−2κa}, κ = √(2m(V₀−E))/ħ" },
{ u:4, f:"First & second order perturbation shifts", b:"E⁽¹⁾=⟨n|H′|n⟩ ;  E⁽²⁾=Σ|H′ₘₙ|²/(Eₙ−Eₘ)" },
{ u:4, f:"Two spin-½ addition", b:"Singlet S=0 (antisym) + Triplet S=1 (sym)" },
{ u:4, f:"Fermi's golden rule", b:"Γ = (2π/ħ)|⟨f|H′|i⟩|² ρ(E_f)" },
{ u:4, f:"Bohr radius", b:"a₀ = 4πε₀ħ²/me² ≈ 0.529 Å ; ⟨r⟩₁ₛ = 3a₀/2" },
{ u:4, f:"E1 selection rules", b:"Δl = ±1 ; Δm = 0, ±1" },

// Thermo & Stat Mech
{ u:5, f:"Carnot efficiency", b:"η = 1 − T_c/T_h (kelvin!)" },
{ u:5, f:"Thermodynamic potentials", b:"H = U+PV ; F = U−TS ; G = H−TS" },
{ u:5, f:"Partition function → everything", b:"F = −kT lnZ ; U = −∂lnZ/∂β ; P = kT ∂lnZ/∂V" },
{ u:5, f:"Maxwell speeds v_p : v̄ : v_rms", b:"√(2kT/m) : √(8kT/πm) : √(3kT/m)" },
{ u:5, f:"FD & BE distributions", b:"n(ε) = 1/[e^{(ε−μ)/kT} ± 1] (+F, −B)" },
{ u:5, f:"Fermi energy (3D)", b:"E_F = (ħ²/2m)(3π²n)^{2/3} ; ⟨E⟩ = 3E_F/5" },
{ u:5, f:"Stefan–Boltzmann & Wien", b:"P = σT⁴ ;  λ_max T = 2.898×10⁻³ m·K" },
{ u:5, f:"Adiabatic relations (ideal gas)", b:"PV^γ = const ; TV^{γ−1} = const" },
{ u:5, f:"Clausius–Clapeyron", b:"dP/dT = L/TΔV" },
{ u:5, f:"Photon gas pressure", b:"P = u/3 ; non-relativistic gas: P = 2u/3" },

// Electronics
{ u:6, f:"Op-amp gains: inverting / non-inverting", b:"−R_f/R_in  /  1 + R_f/R_g" },
{ u:6, f:"Diode equation", b:"I = I₀(e^{V/ηV_T} − 1), V_T ≈ 26 mV @ 300K" },
{ u:6, f:"De Morgan's laws", b:"(AB)′ = A′+B′ ;  (A+B)′ = A′B′" },
{ u:6, f:"RLC resonance & Q", b:"f₀ = 1/2π√(LC) ;  Q = (1/R)√(L/C)" },
{ u:6, f:"BJT current relations", b:"I_C = βI_B ; α = β/(β+1) ; I_E = I_C+I_B" },
{ u:6, f:"Error propagation (product/quotient)", b:"(δf/f)² = (δx/x)² + (δy/y)² ; powers multiply by exponent" },

// Atomic & Molecular
{ u:7, f:"Landé g-factor", b:"g = 1 + [J(J+1)+S(S+1)−L(L+1)] / 2J(J+1)" },
{ u:7, f:"Hund's rules (order)", b:"1) max S  2) max L  3) J = |L−S| (≤half) or L+S (>half)" },
{ u:7, f:"Zeeman splitting", b:"ΔE = g_J m_J μ_B B" },
{ u:7, f:"Rotational levels & line spacing", b:"E_J = BJ(J+1) ; absorption lines spaced 2B" },
{ u:7, f:"Raman selection rule (rotational)", b:"ΔJ = 0, ±2 ; needs anisotropic polarisability" },
{ u:7, f:"Einstein A/B ratio", b:"A/B = 8πhν³/c³ — spontaneous emission wins at high ν" },
{ u:7, f:"Fine structure constant", b:"α = e²/4πε₀ħc ≈ 1/137" },

// Condensed Matter
{ u:8, f:"Bragg's law & cubic spacing", b:"2d sinθ = nλ ; d = a/√(h²+k²+l²)" },
{ u:8, f:"Packing fractions sc / bcc / fcc", b:"0.52 / 0.68 / 0.74" },
{ u:8, f:"Hall coefficient", b:"R_H = 1/nq — sign gives carrier type" },
{ u:8, f:"Debye law & Dulong–Petit", b:"C ∝ T³ (T≪θ_D) → 3R per mole (high T)" },
{ u:8, f:"Mass action law (semiconductor)", b:"np = nᵢ² ; nᵢ ∝ T^{3/2}e^{−E_g/2kT}" },
{ u:8, f:"Flux quantum & Meissner effect", b:"Φ₀ = h/2e ; superconductor expels B (perfect diamagnet)" },
{ u:8, f:"Effective mass", b:"m* = ħ²/(d²E/dk²) — negative near band top ⇒ holes" },

// Nuclear & Particle
{ u:9, f:"Nuclear radius", b:"R = r₀A^{1/3}, r₀ ≈ 1.2 fm — density constant" },
{ u:9, f:"Decay law & half-life", b:"N = N₀e^{−λt} ; t₁/₂ = ln2/λ ; τ = 1/λ" },
{ u:9, f:"Mass–energy conversion", b:"1 u = 931.5 MeV/c² ; ħc = 197.3 MeV·fm" },
{ u:9, f:"Magic numbers", b:"2, 8, 20, 28, 50, 82, 126 (shell closures)" },
{ u:9, f:"Quark content: p, n, π⁺, K⁺", b:"uud, udd, ud̄, us̄" },
{ u:9, f:"Interaction lifetimes", b:"strong ~10⁻²³ s · EM ~10⁻¹⁶ s · weak ≥10⁻¹⁰ s" },
{ u:9, f:"D–T fusion reaction", b:"²H + ³H → ⁴He + n + 17.6 MeV" },
{ u:9, f:"Binding energy peak", b:"~8.8 MeV/nucleon at ⁵⁶Fe — fusion below, fission above" }
];

/* Motivational quotes */
const QUOTES = [
{ q:"Success is the sum of small efforts, repeated day in and day out.", by:"Robert Collier" },
{ q:"The expert in anything was once a beginner.", by:"Helen Hayes" },
{ q:"It always seems impossible until it's done.", by:"Nelson Mandela" },
{ q:"Physics is not about how the world is; it is about what we can say about the world. Keep asking.", by:"Niels Bohr (adapted)" },
{ q:"Genius is 1% talent and 99% hard work.", by:"Albert Einstein" },
{ q:"Don't watch the clock; do what it does. Keep going.", by:"Sam Levenson" },
{ q:"The best way to predict your future is to create it.", by:"Abraham Lincoln" },
{ q:"You don't have to be great to start, but you have to start to be great.", by:"Zig Ziglar" },
{ q:"Study while others are sleeping; work while others are loafing.", by:"William A. Ward" },
{ q:"An investment in knowledge pays the best interest.", by:"Benjamin Franklin" },
{ q:"I have not failed. I've just found 10,000 ways that won't work.", by:"Thomas Edison" },
{ q:"Nature uses only the longest threads to weave her patterns — study the threads.", by:"Richard Feynman" },
{ q:"What I cannot create, I do not understand.", by:"Richard Feynman" },
{ q:"Discipline is choosing between what you want now and what you want most.", by:"Abraham Lincoln (attr.)" },
{ q:"The struggle you're in today is developing the strength you need for tomorrow.", by:"Robert Tew" },
{ q:"Somewhere, something incredible is waiting to be known.", by:"Carl Sagan" },
{ q:"A person who never made a mistake never tried anything new.", by:"Albert Einstein" },
{ q:"Your JRF is hidden in the chapters you are avoiding. Open them.", by:"Every topper, ever" },
{ q:"Push yourself, because no one else is going to do it for you.", by:"Unknown" },
{ q:"Great things never come from comfort zones.", by:"Unknown" },
{ q:"One mock test a week teaches more than ten days of passive reading.", by:"Exam wisdom" },
{ q:"Fall seven times, stand up eight.", by:"Japanese proverb" },
{ q:"The pain of discipline weighs ounces; the pain of regret weighs tonnes.", by:"Jim Rohn" },
{ q:"Energy and persistence conquer all things.", by:"Benjamin Franklin" }
];

/* Shortcut tricks & exam hacks */
const TRICKS = [
{ t:"⏱️ The 3-pass strategy", d:"Pass 1: solve everything instant (< 30 s). Pass 2: the 2-minute ones. Pass 3: gamble only if positive expected value. Never let one question eat 10 minutes." },
{ t:"🎯 Part A first, always", d:"15 attempts × 2 marks = 30 marks in ~35 min at much lower difficulty than Part C. Aptitude marks cost the least effort per mark in the whole paper." },
{ t:"📐 Dimensional analysis kills options", d:"Before solving, check the dimensions of every option. In CSIR-NET, 1–2 options per numerical question routinely die by units alone." },
{ t:"🔢 Limiting cases beat full algebra", d:"Set m→0, T→∞, ω→0, v→c in the options. The formula that survives all limits is the answer — no derivation needed." },
{ t:"➗ ħc = 197 MeV·fm is a weapon", d:"Any quantum estimate: E ~ ħc/R (relativistic) or (ħc)²/2mc²R² (non-relativistic) with mc² in MeV. Solves half of nuclear/atomic estimates in 20 seconds." },
{ t:"🧲 1240 rule for photons", d:"E(eV) = 1240/λ(nm). Balmer-α 656 nm ↔ 1.9 eV instantly. Also: kT at 300 K ≈ 1/40 eV = 25 meV." },
{ t:"⚖️ Negative marking arithmetic", d:"With 4 options, blind guessing is net negative (−25%). But if you eliminate even ONE option, guessing among 3 has positive expectation. Eliminate, then commit." },
{ t:"🔄 Symmetry before integration", d:"Odd integrand over symmetric limits = 0. ⟨x⟩ in any eigenstate of a symmetric potential = 0. Check parity before you compute anything." },
{ t:"📊 Answer-by-substitution", d:"For 'find the eigenvalue/solution' questions, plug options back into the equation. Verification is 5× faster than derivation." },
{ t:"🌡️ Kelvin trap", d:"Every thermodynamics ratio (Carnot, Wien, ideal gas) needs absolute temperature. If options include the °C-computed value, that's the trap, not the answer." },
{ t:"🎲 Degeneracy counting", d:"Hydrogen: n². 3D SHO: (n+1)(n+2)/2. 2D box: count integer pairs with same n₁²+n₂². These three cover almost every degeneracy question asked." },
{ t:"⚡ Order-of-magnitude anchors", d:"Memorise: mc²(e)=0.511 MeV, mc²(p)=938 MeV, a₀=0.53 Å, E₁(H)=−13.6 eV, kT₃₀₀=25 meV, μ_B=5.8×10⁻⁵ eV/T. Estimates then need no lookup." },
{ t:"🧮 Log tricks for decay problems", d:"1/8 = 3 half-lives, 1/1000 ≈ 10 half-lives (2¹⁰=1024). ln2 = 0.693, ln10 = 2.303. Never solve exponentials properly in the hall." },
{ t:"🔺 The 'extreme option' heuristic", d:"When two options are refinements of each other (e.g. 1/√ω vs 1/ω), the exam usually tests the standard result — derive only the exponent, not the prefactor." },
{ t:"📝 Formula sheet ritual", d:"Every Sunday, rewrite your 20 weakest formulas from memory, then check. Writing-from-recall beats re-reading by an order of magnitude (retrieval practice)." },
{ t:"🚫 The sunk-cost rule", d:"Wrong-feeling calculation after 3 minutes? Mark for review and move. Your subconscious keeps working; the return pass solves it in half the time surprisingly often." },
{ t:"🔋 Selection-rule speed kill", d:"Δl=±1 (E1), ΔJ=±1 rotation, ΔJ=0,±2 Raman, Δn=±1 SHO dipole. A quarter of spectroscopy questions die instantly by selection rules." },
{ t:"🧊 Statistical limits cheat", d:"Every quantum distribution → Maxwell–Boltzmann at high T / low density. Every quantum heat capacity → classical (equipartition) at high T. Check options against the classical limit." }
];
