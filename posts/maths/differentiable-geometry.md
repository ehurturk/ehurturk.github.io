### Euclidean Geometry

#### Euclidean Movement

In an Euclidean metric space $(\mathbb{R}^n, d)$, we define the Euclidean distance:
$$
d(A, B) = \sqrt{ (x_{1} + y_{1})^2 + \dots + (x_{n} +y_{n})^2 }
$$
An Euclidean movement is an **automorphism** (isomorphism on algebraic structures $(G, \star), (H, \dot \ )$ where $f(a \star b) = f(a) \dot \ f(b))$ and $G = H$) $f: \mathbb{R}^n \to \mathbb{R}^n$ which is also an **isometry** (which preserves the distance $d(f(A), f(B)) = d(A,B)$). 

Types of Euclidean movement:
1. Identity: maps every point in Euclidean space $A$ to itself
2. Translation: moves every point $A$ by the same amount in a given direction
3. Rotation: circular movement of any point $A$ around a center
4. Scaling: scaling of a point $A$ from the center

### Differentiable Geometry
#### Manifolds
**Intuition**: a manifold is a space that looks like flat $\mathbb{R}^n$ if we zoom in far enough from any point, even if the global shape is curved or twisted. Example is Earth.

**Formal Definition**: A topological $n$-manifold $M$ is a topological space that is:
1. Hausdorff: distinct points have disjoint neighbourhoods (no "doubled" points)
2. Second countable: it has a countable basis for its topology (it isn't pathologically huge)
3. Locally Euclidean: every point $p \in M$ has an open neighbourhood $U$ and a homeomorphism $\phi : U \to \phi(U) \subseteq \mathbb{R}^n$
	1. homeomorphism: a map $f: X \to Y$ between topological spaces is said to be a homeomorphism if:
		- $f$ is a continuous bijection
		- $f^{-1}: Y \to X$ is also continuous
![[Pasted image 20261122013847.png|340]]
##### Transition Maps
The pair $(U, \phi)$ is a chart (eg one city map), and a collection of charts covering the manifold $M$ is the atlas.

Where 2 charts $(U_{\alpha}, \phi_{\alpha})$ and $(U_{\beta}, \phi_{\beta})$ overlap, we can go from one map's coordinates to the other's via the transition map. Let $U_{\alpha}, U_{\beta} \subseteq M$ be open subsets of the manifold $M$, and let $V_{\alpha}, V_{\beta} \subseteq \mathbb{R}^n$ be open subsets of $\mathbb{R}^n$. Then, if we have 2 topological charts $(U_{\alpha}, \phi_{\alpha}):U_{\alpha} \to V_{\alpha}$ and $(U_{\beta}, \phi_{\beta}):U_{\beta} \to V_{\beta}$, we call the composition a **transition map**:
$$
\tau_{\alpha, \beta} := \phi_{\beta} \circ \phi_{\alpha}^{-1} = V_{\alpha} \cap \phi(U_{\alpha} \cap U_{\beta}) \to V_{\beta} \cap \psi(U_{\alpha} \cap U_{\beta})
$$
![[Pasted image 20261122012408.png|263]]
Here, the transition map is also a homeomorphism as both $\phi_{\alpha}, \phi_{\beta}$ are homeomorphisms.

A smooth manifold is a manifold with an atlas whose transition maps are all infinitely differentiable.

> Why does smoothness matter? We want to do calculus on $M$ but we can only differentiate in coordinates, i.e. in some chart. If we differentiate a function in one chart and get a different answer in an overlapping chart, the derivative isn't a property of the manifold at all, just of the choice of the map. Smooth transition maps guarantee that derivatives translate consistently between topological charts via the chain rule.

> Example topological charts: A UV parameterisation of a mesh is a topological chart. A texture atlas with several UV islands is literally an atlas as well, and the seams are the transition maps.
##### Riemannian Manifolds & Riemannian Metrics
A Riemann manifold is a geometric space on which many geometric notions such as distance, angles, length, volume, and curvature are defined.

For a *smooth manifold* $M$, for each point $p \in M$ there is an associated vector space $T_pM$ called the tangent space of $M$ at $p$. Vectors in $T_pM$ therefore are thought of as the vectors tangent to $M$ at $p$.
![[Pasted image 20261121232912.png|124]]

For 3D geometry, the tangent space is a plane with basis vectors $u$ and $v$ in the sphere example.

However, $T_pM$ doesn't come equipped with an inner product. The inner product gives tangent vectors a concept of length and angle.

> The inner product is an important concept for calculus as calculus teaches that to calculate the length of a curve. Therefore, the length of vectors tangent to the curve  must be defined.
> 
> This is because the inner product can define every measurement tool:
> - Length: $||v|| = \sqrt{ v \cdot v }$
> - Angle: $cos \theta = \frac{u \cdot v}{ || u || \ ||v||}$
> - etc.
> 
> To measure the length of a curve, in ordinary calculus we take a curve $\gamma: [a,b] \to \mathbb{R}^n$ and:
> $$
> L(\gamma) = \int_{a}^b ||y'(t)||\  dt
> $$
> And thus we can define $|| y'(t) || = \sqrt{ y'(t) \cdot y'(t) }$ .
> 
> On a manifold, $\gamma'(t)$ now lives in the tangent space $T_{\gamma(t)}M$ which is a different vector space at every point. Therefore, we have to assign an inner product (a measure) in each tanent space, which is exactly what a Riemannian metric is.

A Riemannian metric assigns an inner product on every tangent space.

> **Tangent Spaces: Why are they needed**
> A manifold is **not** a vector space. On a sphere, we can't add two points or subtract them as the resulting point may not simply belong to the sphere. Calculus is built on differences tho, a derivative definition involves the difference. On a curved space, where do derivatives live?
> 
> The answer is the tangent space $T_pM$. The tangent space contains every possible derivative of a curve passing through the point $p$. Therefore, linear algebra works in tangent spaces even though it doesn't work on the manifold $M$ itself.
##### Tangent Spaces
Let's consider smooth curves $\gamma:(-\epsilon, \epsilon) \to M$ with $\gamma(0)=p$. 
Curves $\gamma$ and $\sigma$ are equivalent if, in some chart $\psi$:
$$
\frac{d}{dt} \lvert_{t=0}(\psi \circ \gamma)(t) = \frac{d}{dt} |_{t=0}(\psi \circ \sigma)(t)
$$
For example, consider surfaces in $\mathbb{R}^3$. Suppose a surface is parameterised by $f: U \subseteq \mathbb{R}^2 \to \mathbb{R}^3, \ (u,v) \to f(u,v)$. Then the tangent space at $f(u,v)$ is spanned by these vectors:
$$
f_{u} = \frac{\partial f}{\partial u}, \ \ \ f_{v} = \frac{\partial f}{\partial v}
$$
which are the columns of the Jacobian $J = [f_u, f_v]$. Thus a tangent vector with coordinates $(a,b)$ in parameter space is the 3D vector $J \lparen \matrix{a \\ b} \rparen$ . Therefore, the Jacobian $J$ acts as the basis transformation map $J :  \mathbb{R}^{2 \times 1} \to \mathbb{R}^{3 \times 1}$, from parameter to 3D space.

<div class="ifig" data-fig="tangent-space"></div>
