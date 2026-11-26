import { StudyMaterial } from '../types/study';

export const SAMPLE_MATERIALS: StudyMaterial[] = [
  {
    id: 'mat_cs204_graphs',
    title: 'Data Structures & Graph Algorithms — Complete Midterm Compendium',
    courseCode: 'CS-204',
    subject: 'Computer Science',
    resourceType: 'Lecture Notes',
    difficulty: 'Intermediate',
    fileType: 'PDF',
    description:
      'Annotated lecture notes covering balanced BSTs, red-black rotations, Dijkstra with binary heaps, Bellman-Ford negative cycle detection, and Tarjan strongly connected components.',
    previewContent: `1. Asymptotic Complexity & Amortized Analysis
- Aggregate method, accounting method, and potential function Φ(D_i).
- Dynamic array doubling achieves O(1) amortized append with Φ = 2n - capacity.
- Disjoint Set Union (Union-Find) with union by rank and path compression runs in O(α(n)) per operation.

2. Shortest Path Algorithms
- BFS (Unweighted): O(V + E), guarantees minimum edge count.
- Dijkstra (Non-negative weights): O((V + E) log V) using a binary min-heap; fails when negative edges relax already-settled vertices.
- Bellman-Ford (Arbitrary weights): Relaxes all edges V - 1 times in O(VE); a V-th relaxation detects reachable negative-weight cycles.

3. Minimum Spanning Trees
- Cut Property: The minimum-weight edge crossing any cut belongs to some MST.
- Kruskal's Algorithm: Sort edges O(E log E), accept edge (u, v) if find(u) != find(v).
- Prim's Algorithm: Grow single tree from arbitrary root using priority queue in O((V + E) log V).

4. Exam Checklist
- Always verify whether the input graph is directed, weighted, or potentially disconnected before selecting an algorithm.
- State loop invariants explicitly when proving greedy correctness.`,
    tags: ['algorithms', 'graphs', 'trees', 'midterm'],
    uploaderUid: 'seed_elena',
    uploaderName: 'Elena Rostova',
    uploadDate: '2026-11-18',
    fileName: 'CS204_Graph_Algorithms_Notes.pdf',
    fileSize: '3.4 MB',
    pages: 42,
    downloads: 1284,
    upvotes: 196,
    visibility: 'public',
    source: 'sample',
  },
  {
    id: 'mat_math301_vector',
    title: 'Multivariable Calculus & Vector Fields — Past Midterm Papers (2023–2025)',
    courseCode: 'MATH-301',
    subject: 'Mathematics',
    resourceType: 'Past Papers',
    difficulty: 'Advanced',
    fileType: 'PDF',
    description:
      'Three complete past midterm exam papers with step-by-step worked solutions on line integrals, conservative vector fields, Green’s theorem, and flux integrals via Stokes’ theorem.',
    previewContent: `Paper A — Problem 1: Conservative Vector Fields
Given F(x, y, z) = (2xy + z^3, x^2 + 2yz, 3xz^2 + y^2):
(a) Verify curl(F) = 0 across R^3, which is simply connected.
(b) Construct potential function f(x, y, z) = x^2*y + x*z^3 + y^2*z + C.
(c) Evaluate ∫_C F · dr from (0, 1, 0) to (1, 2, 1) using the Fundamental Theorem for Line Integrals: f(1, 2, 1) - f(0, 1, 0) = (2 + 1 + 4) - 0 = 7.

Paper A — Problem 2: Divergence Theorem Application
Compute the outward flux of G(x, y, z) = (x^3 + y sin z, y^3 + z cos x, 3z) across the unit sphere S: x^2 + y^2 + z^2 = 1.
- div(G) = 3x^2 + 3y^2 + 3.
- Convert to spherical coordinates: ∫_0^{2π} ∫_0^π ∫_0^1 (3ρ^2 sin^2 φ + 3) ρ^2 sin φ dρ dφ dθ.
- Final outward flux evaluates to 24π / 5.

Grading Rubrics & Common Pitfalls
- Always check orientation (outward normal vs. induced boundary orientation via right-hand rule).
- Explicitly verify simply-connected domain conditions before claiming curl(F) = 0 implies path independence.`,
    tags: ['calculus', 'vector-fields', 'stokes-theorem', 'solutions'],
    uploaderUid: 'seed_marcus',
    uploaderName: 'Marcus Chen',
    uploadDate: '2026-11-15',
    fileName: 'MATH301_Past_Midterms_Solved.pdf',
    fileSize: '2.1 MB',
    pages: 18,
    downloads: 942,
    upvotes: 154,
    visibility: 'public',
    source: 'sample',
  },
  {
    id: 'mat_phys102_maxwell',
    title: 'Electromagnetism & Maxwell’s Equations — Exam Formula Cheat Sheet',
    courseCode: 'PHYS-102',
    subject: 'Physics',
    resourceType: 'Cheat Sheets',
    difficulty: 'Introductory',
    fileType: 'PDF',
    description:
      'Two-page dense reference sheet summarizing Gauss’s law, electric potential, capacitance, Ampère-Maxwell law, Faraday induction, Poynting vector, and SI unit conversions.',
    previewContent: `Maxwell's Equations (Integral & Differential Forms)
1. Gauss's Law for Electricity:
   ∮ E · dA = Q_enc / ε_0   |   ∇ · E = ρ / ε_0
2. Gauss's Law for Magnetism:
   ∮ B · dA = 0             |   ∇ · B = 0
3. Faraday's Law of Induction:
   ∮ E · dl = -dΦ_B / dt    |   ∇ × E = -∂B / ∂t
4. Ampère-Maxwell Law:
   ∮ B · dl = μ_0 I_enc + μ_0 ε_0 (dΦ_E / dt)   |   ∇ × B = μ_0 J + μ_0 ε_0 ∂E / ∂t

Key Electromagnetic Relations
- Lorentz Force: F = q(E + v × B)
- Energy Density: u = (1/2) ε_0 E^2 + (1 / 2μ_0) B^2
- Poynting Vector (energy flux): S = (1 / μ_0) (E × B)
- Wave Speed in Vacuum: c = 1 / sqrt(μ_0 ε_0) ≈ 2.998 × 10^8 m/s

Symmetry Guide for Gauss & Ampère
- Spherical charge -> Concentric sphere Gaussian surface.
- Infinite line/cylinder -> Coaxial cylindrical pillbox.
- Infinite sheet -> Rectangular/cylindrical pillbox piercing the plane.`,
    tags: ['electromagnetism', 'maxwell', 'formulas', 'physics'],
    uploaderUid: 'seed_priya',
    uploaderName: 'Priya Nair',
    uploadDate: '2026-11-21',
    fileName: 'PHYS102_Maxwell_CheatSheet.pdf',
    fileSize: '680 KB',
    pages: 4,
    downloads: 1620,
    upvotes: 241,
    visibility: 'public',
    source: 'sample',
  },
  {
    id: 'mat_econ210_islm',
    title: 'Macroeconomics: Monetary Policy, IS-LM & Mundell-Fleming Seminar Deck',
    courseCode: 'ECON-210',
    subject: 'Economics',
    resourceType: 'Slides',
    difficulty: 'Intermediate',
    fileType: 'PPTX',
    description:
      'Visual slide deck tracing goods-market equilibrium (IS), liquidity preference (LM), central bank interest rate rules, liquidity traps, and open-economy exchange rate regimes.',
    previewContent: `Slide 1–8: Goods Market & IS Curve
- Aggregate demand: Y = C(Y - T) + I(Y, r) + G + NX.
- Higher real interest rate r lowers investment I(r), shifting planned expenditure downward and reducing equilibrium output Y.
- Fiscal expansion (↑G or ↓T) shifts IS rightward; multiplier = 1 / (1 - c_1).

Slide 9–18: Money Market & LM / MP Curves
- Real money supply M/P equals real money demand L(i, Y).
- Modern central banks target nominal policy rate i via Taylor Rule: i_t = r* + π_t + 0.5(π_t - π*) + 0.5(y_t - y*).
- Zero Lower Bound (ZLB): When i ≈ 0, conventional monetary expansion loses traction, raising the fiscal multiplier.

Slide 19–36: Open-Economy Mundell-Fleming Trilemma
- Impossible Trinity: A country cannot simultaneously maintain (1) fixed exchange rate, (2) free capital mobility, and (3) independent monetary policy.
- Under floating rates with perfect capital mobility, monetary expansion depreciates the currency and boosts net exports, amplifying output gains.`,
    tags: ['macroeconomics', 'is-lm', 'monetary-policy', 'slides'],
    uploaderUid: 'seed_jonas',
    uploaderName: 'Jonas Lindholm',
    uploadDate: '2026-11-12',
    fileName: 'ECON210_ISLM_Monetary_Slides.pptx',
    fileSize: '5.8 MB',
    pages: 36,
    downloads: 615,
    upvotes: 92,
    visibility: 'public',
    source: 'sample',
  },
  {
    id: 'mat_lit115_modernism',
    title: 'Modernist Narrative Techniques: Woolf, Joyce & Eliot — Close Reading Guide',
    courseCode: 'LIT-115',
    subject: 'Literature',
    resourceType: 'Lecture Notes',
    difficulty: 'Introductory',
    fileType: 'DOCX',
    description:
      'Structured literary analysis guide unpacking free indirect discourse in Mrs. Dalloway, stream of consciousness in Ulysses, and mythic fragmentation in The Waste Land.',
    previewContent: `1. Free Indirect Discourse in Virginia Woolf's Mrs. Dalloway
- Blends third-person narration seamlessly with the interior cadence and diction of a character's consciousness ("Mrs. Dalloway said she would buy the flowers herself").
- Enables fluid transitions between Clarissa Dalloway's post-war London walk and Septimus Warren Smith's trauma without overt narrative breaks.

2. Interior Monologue & Epiphany in James Joyce
- Unlike Victorian omniscient realism, Joyce records associative sensory impressions in real time.
- Structural scaffolding: Ulysses maps eighteen episodes onto Homer's Odyssey, contrasting heroic myth against ordinary Dublin life on 16 June 1904.

3. Allusion & Fragmentation in T. S. Eliot's The Waste Land
- Collage of polyphonic voices, multilingual citations, and Grail-legend motifs ("These fragments I have shored against my ruins").
- Objective correlative: evoking emotion through concrete external objects and situations rather than direct statement.

Essay Writing Strategy
- Anchor every thematic claim in a specific syntactic shift, recurring image, or temporal jump within a 4-to-6 line quotation.`,
    tags: ['modernism', 'close-reading', 'woolf', 'joyce'],
    uploaderUid: 'seed_claire',
    uploaderName: 'Claire Beaumont',
    uploadDate: '2026-11-09',
    fileName: 'LIT115_Modernist_Reading_Guide.docx',
    fileSize: '1.1 MB',
    pages: 14,
    downloads: 478,
    upvotes: 84,
    visibility: 'public',
    source: 'sample',
  },
  {
    id: 'mat_cs340_os',
    title: 'Operating Systems: Concurrency, Deadlocks & Virtual Memory Cheat Sheet',
    courseCode: 'CS-340',
    subject: 'Computer Science',
    resourceType: 'Cheat Sheets',
    difficulty: 'Advanced',
    fileType: 'PDF',
    description:
      'High-density systems reference covering mutexes, condition variables, Coffman deadlock conditions, multi-level page tables, TLB miss handling, and CFS scheduling.',
    previewContent: `1. Concurrency & Synchronization Primitives
- Condition Variable Pattern: Always wait inside a while() loop to guard against Mesa semantics and spurious wakeups:
  lock(&m); while (!ready) cond_wait(&cv, &m); unlock(&m);
- Coffman Deadlock Conditions (all 4 required): Mutual Exclusion, Hold & Wait, No Preemption, Circular Wait.
- Deadlock Prevention: Enforce total lock ordering to break Circular Wait.

2. Virtual Memory & Address Translation
- 64-bit x86-64 uses 4-level paging (PML4 -> PDPT -> PD -> PT) with 4 KB pages (12-bit offset).
- Effective Access Time (EAT) = α(T_TLB + T_mem) + (1 - α)(T_TLB + (n + 1)T_mem), where α is TLB hit ratio.
- Page Replacement: Belady's anomaly occurs in FIFO, never in stack algorithms like LRU or Optimal (MIN). Clock algorithm approximates LRU using a single reference bit.

3. File Systems & Crash Consistency
- Write-Ahead Logging (Journaling): Write metadata/data transactions to journal with commit block before checkpointing to home locations.`,
    tags: ['operating-systems', 'concurrency', 'virtual-memory', 'systems'],
    uploaderUid: 'seed_dev',
    uploaderName: 'Devon Takahashi',
    uploadDate: '2026-11-22',
    fileName: 'CS340_OS_Systems_CheatSheet.pdf',
    fileSize: '920 KB',
    pages: 6,
    downloads: 1138,
    upvotes: 218,
    visibility: 'public',
    source: 'sample',
  },
  {
    id: 'mat_math208_svd',
    title: 'Linear Algebra: Eigenvalues, Orthogonal Projections & SVD Lecture Slides',
    courseCode: 'MATH-208',
    subject: 'Mathematics',
    resourceType: 'Slides',
    difficulty: 'Intermediate',
    fileType: 'PPTX',
    description:
      'Illustrated deck explaining Gram-Schmidt orthogonalization, least-squares normal equations, spectral theorem for symmetric matrices, and low-rank SVD approximation.',
    previewContent: `Part I: Four Fundamental Subspaces & Orthogonality
- Row space C(A^T) ⊥ Null space N(A) in R^n; Column space C(A) ⊥ Left null space N(A^T) in R^m.
- Projection onto column space of A (full column rank): P = A(A^T A)^{-1} A^T.
- Least Squares solution minimizes ||Ax - b||_2 via normal equations A^T A x_hat = A^T b.

Part II: Spectral Theorem
- Every real symmetric matrix A = A^T has real eigenvalues and an orthonormal eigenbasis: A = Q Λ Q^T.
- Positive definite tests: all eigenvalues λ_i > 0, all leading principal minors > 0, x^T A x > 0 for x ≠ 0.

Part III: Singular Value Decomposition (SVD)
- Any m × n matrix factors as A = U Σ V^T where U (m × m) and V (n × n) are orthogonal and Σ holds non-negative singular values σ_1 ≥ σ_2 ≥ ... ≥ 0.
- Eckart-Young Theorem: Truncating to the top k singular values yields the optimal rank-k approximation in both Frobenius and spectral norms.`,
    tags: ['linear-algebra', 'svd', 'eigenvalues', 'projections'],
    uploaderUid: 'seed_sofia',
    uploaderName: 'Sofia Alvarez',
    uploadDate: '2026-11-19',
    fileName: 'MATH208_Eigenvalues_SVD_Deck.pptx',
    fileSize: '4.3 MB',
    pages: 48,
    downloads: 834,
    upvotes: 139,
    visibility: 'public',
    source: 'sample',
  },
  {
    id: 'mat_econ305_gametheory',
    title: 'Game Theory & Mechanism Design — 2025 Final Examination & Answer Key',
    courseCode: 'ECON-305',
    subject: 'Economics',
    resourceType: 'Past Papers',
    difficulty: 'Advanced',
    fileType: 'DOCX',
    description:
      'Complete final exam covering mixed-strategy Nash equilibrium, subgame-perfect equilibrium in Rubinstein bargaining, Bayesian games, and Vickrey second-price auctions.',
    previewContent: `Question 1: Mixed-Strategy Nash Equilibrium (25 pts)
- Indifference Principle: In a completely mixed Nash equilibrium, each player chooses probabilities that make the opponent indifferent across all pure strategies in the support.
- Always verify no profitable deviation exists outside the support.

Question 2: Subgame Perfection & Backward Induction (25 pts)
- Infinite-horizon Rubinstein alternating-offers bargaining with discount factors δ_1, δ_2 ∈ (0, 1):
  Unique SPE share for Player 1 is (1 - δ_2) / (1 - δ_1 δ_2).
- Patient players capture larger shares; immediate agreement occurs in round 1.

Question 3: Auctions & Revenue Equivalence (50 pts)
- Vickrey (Second-Price Sealed-Bid) Auction: Bidding true valuation b_i(v_i) = v_i is a weakly dominant strategy regardless of beliefs over rivals.
- Revenue Equivalence Theorem: Under independent private values, risk neutrality, and symmetric bidders, any efficient auction giving zero surplus to the lowest type yields identical expected seller revenue.`,
    tags: ['game-theory', 'nash-equilibrium', 'auctions', 'final-exam'],
    uploaderUid: 'seed_amir',
    uploaderName: 'Amir Patel',
    uploadDate: '2026-11-05',
    fileName: 'ECON305_GameTheory_Final2025.docx',
    fileSize: '1.6 MB',
    pages: 12,
    downloads: 529,
    upvotes: 108,
    visibility: 'public',
    source: 'sample',
  },
];
