In both smooth and discrete settings, we have 2 notions of geodesics:
- Shortest geodesics
- Straightest geodesics

They are both important concepts as they describe the 2 different way of traversing through a curved surface.

To better understand the concept of shortest geodesics, lets turn our attention into Euclidean spaces and consider shortest paths between 2 points in an Euclidean space, therefore starting from planar curves.
### Shortest Planar Curves
For any 2 points $p$ and $q$ in an Euclidean space, what is the shortest route between them? Consider all possible ways of going to $q$ from $p$:

![[planar-routes.tex|396]]

Obviously, the shortest route is the Euclidean line segment that passes through $p$ and $q$.  This shortest path is *unique*, as for any nearby points on this line segment, the shortest route between them is still this Euclidean line segment.

This gives us a notion of a **locally shortest path** in the Euclidean domain. What are the techniques to show that it is in fact the shortest path through? We will explore them below.
#### Geometric Perspective - Minimizing Dirichlet Energy
We want the shortest curve $\gamma : [0,1] \to \mathbb{R}^2$ that is subject to $\gamma(0) = p, \ \gamma(1) =q$. This should satisfy
$$
\gamma^\star = \arg \min_{\gamma} L(\gamma) =  \arg \min_{\gamma} \int_{0}^1 || \gamma'(t)|| \ dt
$$
subject to boundary conditions
$$
\gamma(0) = p, \quad \quad \gamma(1) = q
$$

![[curve-length.tex|360]]

The *non arc-length parameterized* curve has a **Dirichlet Energy**, which measures *smoothness* of the curve:
$$
E_{D}(\gamma) = \int_{0}^1 || \gamma' (t) ||^2 \ dt
$$

The Dirichlet Energy has a nice connection to the length of a curve. To show it, we can write $\gamma$ as a reparameterization of a unit speed curve $\hat{\gamma} : [0, L] \to \mathbb{R}^2$.

> Essentially, $\hat{\gamma}$ and $\gamma$ are the same curves, it is just that we travel along the curve $\hat{\gamma}$ at unit speed, meaning that points are placed equidistant to each other.
##### Reparameterization to Unit-Speed Curve
This reparameterization is done via a **speed function** $c : [0,1] \to \mathbb{R}$ with boundary conditions
$$
c(0) = 0, \quad \quad c(1) = L
$$
With this reparameterization, the original curve can be written as:
$$
\gamma(t) = \hat{ \gamma}(c(t)), \quad \quad \text{thus} \quad \quad || \gamma'(t)|| = || c'(t)||
$$
due to $\hat{\gamma}$ being unit speed, i.e. $||\hat{ \gamma}(s)||=1$.

Now we can find the *smoothest curve* by solving this optimization problem
$$
\min_{\gamma} E_{D}(\gamma) = \min_{\hat{\gamma}}\left( \min_{c} \int_{0}^1  (c'(t))^2 \ dt\right)
$$
Let's visualize the speed function and how it affects the curve $\hat{ \gamma}$:
<div class="ifig" data-fig="speed-function" style="max-width:576px"></div>

The speed function with the smallest $c'$ will be the **linear line** with slope $L$, therefore the parameterized curve with the smallest Dirichlet energy is the arch length parameterized curve.

Thus:
$$
\min_{\gamma} E_{D}(\gamma) = \min_{\hat{\gamma}}\left(  \int_{0}^1  L^2 \ dt\right) = \min_{\hat{ \gamma}} L^2
$$
Therefore, a unit-speed curve with linear speed function will minimize the Dirichlet energy, which in turn will minimize the length of the curve.

### Shortest Geodesics 

#### From Planar Curves to Curves on Surfaces
Previously we have shown that the shortest curve connecting any two points $p, q \in \mathbb{R}^2$ is the Euclidean line segment.

What happens if the points are on a curved surface $M$?

Consider a unit sphere and 2 points $p$ and $q$ on the sphere as shown below:

![[sphere-chord.tex|243]]

The Euclidean line segment connecting these two points is still the shortest path in the ambient space $\mathbb{R}^3$. However, it is no longer a valid solution to our problem, as it leaves the surface.

Therefore, we need to modify our original optimization problem by introducing an additional constraint:
$$
\gamma(0) = p, \quad \gamma(1) = q, \quad \gamma(t) \in M
$$
We will refer to such a globally length-minimizing curve as a _shortest geodesic_.

#### Globally vs Locally Shortest Paths
Lets imagine the possible routes to go from $p$ to $q$. I have shown some ways (some are nonsensical, but still are possible routes) to go to point $q$ below:

![[sphere-routes.tex|540]]

A curve is said to be _locally shortest_ if every sufficiently small segment of the curve is a shortest path between its own endpoints.

Observe that although the second curve travels around the sphere the longer way, any sufficiently small segment along this curve is still a shortest path between the endpoints of that segment.

This motivates a more general definition.

> **Definition.** A geodesic is a curve that is locally length-minimizing, meaning that sufficiently short subarcs minimize length between their endpoints.

Consequently, every globally shortest path is a geodesic, but a geodesic need not be globally shortest.

#### Dirichlet Energy
Previously, we established that minimizing Dirichlet energy is equivalent to finding the shortest curve with constant-speed parameterization.

An important observation is that our previous derivation did not depend on the curve being planar. Therefore, the following optimization problem still holds for curved surfaces with the additional constraint of $\gamma(t) \in M$:
$$
\min_\gamma E_D(\gamma) = \min_\gamma\int_0^1\|\gamma'(t)\|^2 \ dt = \min_{\gamma} \int_{0}^1 g(\gamma'(t), \gamma'(t)) \ dt
$$
where $g$ is the **geodesic distance function**.
### Straightest Geodesics
Another notion of geodesics is them being straightest, which means having minimal curvature and variation along the path. This is quite an important property (especially for discrete domains), as in the discrete domain having the shortest geodesic doesn't imply having the straightest one.

Again, we can make our way up to curved surfaces starting from planar curves and Euclidean domain.
#### Straightest Paths
In Euclidean domain, a curve that is straight as possible has the following properties:
1. **Geometric property**: no curvature
2. **Dynamic property**: no acceleartion

This means that the path travels in a constant angle and without any change in speed, as shown below:
![[straight-line.tex|220]]
Lets generalize this to curves in manifolds.

#### Straightness - Geometric Perspective
Lets consider a curve $\gamma(s)$ with a tangent $T$, a surface normal $N$ and binormal $B = T \times N$.

![[darboux-frame.tex|414]]

Geometrically, the curvature, or *bending* of a curve can be decomposed into 2 pieces:
- **Normal Curvature**: $\kappa_{n} = N \cdot \frac{dT}{ds}$
- **Geodesic Curvature**: $\kappa_{g} = B \cdot \frac{dT}{ds}$

The normal curvature is forced, and is due to the inherent curvature of the manifold $M$. However, any additional curvature beyond this forced amount is considered the **geodesic curvature**.

A curve that travels as straight as possible along the surface should have no turning within its tangent plane. Therefore, we have that:
$$
\text{A geodesic is a curve where } \kappa_{g} = 0
$$

### Equivalence of Shortest and Straightest Geodesics
For smooth surfaces, it is the case that a shortest geodesic betweeen 2 points $p$ and $q$ is indeed the straightest geodesic between $p$ and $q$.

This is due to the fact that a locally shortest geodesic minimizes the Dirichlet energy and makes it stationary, which implies a zero tangential acceleration and thus a zero geodesic curvature $\kappa_g = 0$. This then implies the second characterization, that is that it is also the straightest geodesic.

<div class="ifig" data-fig="shortest-straightest" style="max-width:576px"></div>

We have established that on smooth surfaces, locally shortest and straightest curves are equivalent. However, does this equivalence continue to hold when we discretize our surface into a triangle mesh?

### Credits
These notes are based on Keenan Crane's [lecture on geodesics](https://youtu.be/uojNGbVtlsQ?si=_1Fc9bpNgGrGpu4b).
