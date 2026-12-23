> This paper is https://d38rqfq1h7iukm.cloudfront.net/media/papers/Vicini2021PathReplay.pdf, and authors talk about **Path Replay Backpropagation** in which they provide an algorithm to have constant memory with liner time complexity for differentiable rendering.

In a typical RGB renderer, the color value of a pixel is computed by shooting rays from the camera and tracing the ray paths until it hits a light source.
![[Pasted image 20261122143638.png]]
This is called the path tracing, or global illumination.

As a brief background, I would suggest you to learn more about [[Introduction to Radiometry & Surface Reflection]] and how light propagation & reflection is described via mathematical tools. 

In this paper, the authors approach the problem of *inverse rendering* through a mathematical framework and seek to have a linear time and constant memory method for differentiable rendering, path replay backpropagation.

A question the authors ask is:
> How do we efficiently compute the gradient of the light's contribution with respect to scene parameters, such as the nearby texels, etc.?

Before answering this question, I want to explore why we ever want to differentiate this contribution. 

###  Background

#### Differentiable Rendering
PBR techniques estimate high dimensional integrals on the space of light paths to compute intensities $I_j$ of pixels $j = 1, \dots, n$ defined as:
$$
I_{j}(\pi) = \int_{\mathcal{P}}f_{j}(\textbf{x}, \mathbf{\pi}) \ \text{d} \textbf{x}
$$
In this integral:
- $\pi$: scene parameters, which encode a representation of the virtual scene (such as configuration of material and geometry)
- $\mathcal{P}$: space of all light paths (eg every 1 bounce path, every 2 bounce path and so on)
- $\mathbf{x} \in \mathcal{P}$: one specific sequence of 3D points where light bounces, starting at a light source and ending at the camera sensor. We can denote the light source point as $\mathbf{x}_{0}$ and the camera (if it ever ends in camera) as $\mathbf{x}_{e}$.
- $f_j(\mathbf{x}, \pi)$: quantifies the contribution of this path towards a pixel measurement $j$.

Such a measurement contribution function ($f_{j}$) can be defined for a path $\mathbf{x} = (x_{0}, \dots, x_{k})$ with $x_0$ on light and $x_k$ on camera as:
$$
f_{j}(\mathbf{x}, \pi) = L_{e}(\mathbf{x}_{0}, \omega_{0}; \pi) \bigl[ \prod^{k-1}_{i} f_{r}(x_{i}, \omega_{i}^{in}, \omega_{i}^{out}; \pi) \ |\cos \theta_{i}| \bigr] W_{j}
$$
which combines the light's emitted radiance $L_e$, BRDFs, and geometry terms at every bounce along the path, multiplied by the pixel's sensitivity to that ray $W_j$.

However, inverse rendering techniques aim to go from the rendered image to the virtual scene. This involves solving the following minimization problem:
$$
\hat{\pi}=\arg\min_{\pi} g(\textbf{I}(\mathbf{\pi}))
$$
Here, $g$ is a **differentiable** objective function that takes the full image $\textbf{I}$ as input and outputs some form of loss.

> An example (simplest case) of $g$ is $|| \mathbf{I}(\mathbf{\pi}) -\mathbf{I_{t}} ||^2$

Differentiable rendering techniques approach this minimization problem using gradient based optimizations. This requires the ability to **differentiate** the full process of image formation:
$$
\partial_{\pi} I_{j}(\pi) = \partial_{\pi} \int_{\mathcal{P}}f_{j}(\mathbf{x}, \pi) \ \text{d} \mathbf{x} = \int_{\mathcal{P}} \partial_{\pi} f_{j}(\mathbf{x}, \pi) \ \text{d} \mathbf{x} 
$$
> Differentiating under the integral sign holds in this case as the image integral is continuous, which is assumed.

#### Monte Carlo Methods
In computer graphics (or any field with discrete resources), these integrals cannot be solved analytically due to the complex 3D scene with lots of possible light bounces. These integrals can be evaluated using **Monte Carlo importance sampling techniques** and are constructed using **inverse transform sampling** that reparameterize the integral.

> The sampling strategy may potentially produce different distributions depending on the parameter $\pi$, therefore samples from the inverse transform sampling technique can be understood to smoothly follow the motion of the underlying sampling strategy with respect to perturbations in $\pi$, which influences the variance properties of the resulting estimators of the differential integral.

###### Importance & Inverse Transform Sampling
Therefore, with the idea of inverse transform sampling applied to the original pixel intensity integral, we get:
$$
I_{j}(\pi) = \int_{\mathcal{P}} f_{j}(\mathbf{x}, \pi) \ d \mathbf{x} =  \int_{\mathcal{U}} f_{j}(T(\mathbf{u}), \pi) \ \det (J(\mathbf{u})) \ d\mathbf{u} = \int_{\mathcal{U}} \frac{f_{j}(T(\mathbf{u}), \pi)}{p(T(\mathbf{u}))} \ d \mathbf{u}
$$
Here, the integration domain $\mathcal{P}$ is parameterized via the inverse transform mapping $T: \mathcal{U} \to \mathcal{P}$ where $\mathcal{U} = [0,1)^n$ is a unit sized uniformly sampled hypercube.

The inverse transform mapping $\mathbf{x} = T(\mathbf{u})$ is constructed from a target probability density function $p(\mathbf{x})$ so that $\det(J(\mathbf{u})) = p(\mathbf{x})^{-1}$. 

We can then do importance sampling by noticing that the best distribution $p$ for the Monte Carlo estimate also depends on scene parameters in addition to $\mathbf{x}$ (as $\pi$ is one of the parameters of $f_j$). Therefore, we can let the mapping $T$ also depend on $\pi$ too and have
$$
I_{j}(\pi) = \int_{\mathcal{U}} \frac{f_{j}(T(\mathbf{u}, \pi), \pi)}{p(T(\mathbf{u}, \pi), \pi)} \ d \mathbf{u}
$$
###### Attached Differential Sampling
In addition, inverse rendering concerned about the gradient of this, therefore differentiating the re parameterized integral yields the so-called **attached differential sampling strategy**, where samples are geometrically attached to the motion of $T(\mathbf{u}, \pi)$ with respect to perturbations in $\pi$:
$$
\partial_{\pi}I_{j}(\pi) = \int_{\mathcal{U}} \partial_{\pi} \big[ \frac{f_{j}(T(\mathbf{u}, \pi), \pi)}{p(T(\mathbf{u}, \pi), \pi)} \big] \ d \mathbf{u}
$$

### Radiative Backpropagation
For iterative optimization methods, gradients of the light intensities with respect to scene parameters $\pi$ must be computed as the light traverses the scene. 

This is achieved via **automatic differentiation** and usually has 2 modes of doing it:
1. Forward Mode (primal trace)
2. Reverse Mode (adjoint trace)

Forward mode autodifferentiation is done as the light traverses and bounces the scene, collecting information about partial derivatives. However, each full gradient computation is for a particular scene parameter $\pi_j$, hence it requires multiple iterations of the same forward pass starting from different scene parameters to achieve the full Jacobian for the final image intensity of pixel $j$: $I_{j}$ .

Reverse mode improves on this: as forward pass progresses, it collects computation information on the gradients, however does not calculate them. Instead, it stores gradient information in the memory and then once the forward pass (primal trace) is completed, it easily computes the gradient w.r.t any scene parameter $\pi_j$ easily, without doing multiple iterations for different parameters. This is called differentiation by memoization, however has a cost of high memory complexity.

Recent papers (Nimier-David et al (2020)) instead exploit properties unique to light transport and turn reverse mode derivative propagation into an independent simulation that transports derivative radiation from sensors to objects with differentiable parameters.

Here is an explanation of it for surface-only case, where the light transport in a scene satisfies the following energy balance equation:
$$
L_{o}(\mathbf{x}, \mathbf{\omega})=L_{e}(\mathbf{x}, \mathbf{\omega}) + \int_{S^2}L_{i}(\mathbf{x}, \mathbf{\omega'})f_{s}(\mathbf{x}, \mathbf{\omega}, \mathbf{\omega}') \ \text{d} \mathbf{\omega}'^{\bot}
$$
Here:
- $L_o$: outgoing radiance
- $L_e$: emitted radiance
- $L_i$: incident radiance
- $f_s$: **bidirectional scattering distribution** function (BSDF)

The incident radiance and BSDF is integrated over projected solid angles.

###  Differential Scattering Equation (Nimier-David et al.)
Nimier-David et al. applies the gradient with respect to $\pi$:
$$
\begin{align*}
\partial_{\pi}L_{o}(\mathbf{x}, \mathbf{\omega})=\partial_{\pi}L_{e}(\mathbf{x}, \mathbf{\omega}) + &\int_{S^2} f_{s}(\mathbf{x}, \mathbf{\omega}, \mathbf{\omega'})\ \partial_{\pi}L_{i}(\mathbf{x}, \mathbf{\omega'})\\&+L_{i}(\mathbf{x}, \mathbf{\omega'}) \ \partial_{\pi}f_{s}(\mathbf{x}, \mathbf{\omega}, \mathbf{\omega'})\ \text{d} \mathbf{\omega'}^{\bot}
\end{align*}
$$
This equation is another kind of energy balance that now involves *differential radiance* $\partial_{\pi} L_i$, $\partial_{\pi}L_{e}$, and $\partial_{\pi}L_{o}$ and this is a case for a single scene parameter $\pi_j$.

Ways of obtaining $\partial_{\pi}L_o$ are explained below.

#### Forward Pass (Primal Trace)
The forward renderer takes scene parameters $\pi$ and renders an RGB image $\mathbf{I}$. This is the resulting 2D image computed from the 3D scene, hence this is a forward problem.

Once the 2D forward pass is rendered, the objective (loss) function $g$ is used to evaluate the error $\mathcal{L} = g(\mathbf{I})$. With simple $g$ functions such as MSE, loss can be represented as 
$$
\mathcal{L} = g(\mathbf{I}) = \frac{1}{2} || \mathbf{I} - \mathbf{I}_{\text{ref}} ||^2_{2}
$$
Once $g$ is also defined, taking $\delta \mathbf{I}$ is relatively easy as it is a single step operation. In the $\mathcal{L}$ case defined above, it would simply equal to $\delta \mathbf{I} = \mathbf{I} - \mathbf{I}_{\text{ref}}$.
###### Problem: Quadratic Time Complexity per Path
The original rendering equation had only 1 unknown, which is the ordinary incident radiance $L_i$. The differential rendering equation, however, also references this ordinary incident radiance $L_i$, in addition, it also references the differential radiance $\partial_{\pi} L_i$. Therefore, solving for $\partial L_o$ requires solving for $L_i$ along the way as well.

```c++
float primal(vec3 ray, size_t depth) {
    if (depth == 0) return 0;
    // sample_bsdf does roughly the following:
    // 1. generate 2 uniform random numbers
    // 2. sample a new (random) direction `next_ray`
    //     - inverse transform to sample brom bsdf_pdf(w_j) (importance sampling)
    // 3. evaluate the BSDF with pos, ray, and next_ray to get bsdf_value
    // 4. also return bsdf_pdf = bsdf_pdf(next_ray)
    auto [next_ray, bsdf_value, bsdf_pdf_v] = sample_bsdf(/* pos */, ray);
    // 1 recursive call:
    return L_e(...) + primal(next_ray, depth-1) * bsdf_value / bsdf_pdf_v;
}
```
Therefore, a path of depth $N$ costs $N$ ray traces. 

> Due to multi-sampling of Monte Carlo estimation, we would call `primal_recursive` multiple times to sample a light "path" multiple times, and the light path here is computed in a recursive fashion as shown.

#### Naive Double Recursive Solver for Differential Radiance
Trying to solve the differential rendering function by implementing it directly would yield a naive way of computing $\partial_{\pi} L_{o}$ as it required $O(N^2)$ time complexity.

The implementation would look like the following recursive function:
```c++
float diff(vec3 ray, size_t depth) {
    if (depth == 0) return 0;
    // sample_bsdf does roughly the following:
    // 1. generate 2 uniform random numbers
    // 2. sample a new (random) direction `next_ray`
    //     - inverse transform to sample brom bsdf_pdf(w_j) (importance sampling)
    // 3. evaluate the BSDF with pos, ray, and next_ray to get bsdf_value
    // 4. also return bsdf_pdf = bsdf_pdf(next_ray)
    auto [next_ray, bsdf_value, bsdf_pdf_v] = sample_bsdf(/* pos */, ray);
    // 2 recursive calls:
    auto dLi = diff(next_ray, depth-1);  // differential incident radiance
    auto Li = primal(next_ray, depth-1); // ordinary incident radiance
    return dLe + (dLi * bsdf_value / bsdf_pdf_v) + (Li * d_fs / bsdf_pdf_v);
}
```
This recursive `diff` function costs $O(N^2)$ hence has quadratic growth in the amount of computation as maximum path length $N$ increases. Also note that this computes the gradient for a single scene parameter, therefore to obtain the full gradient we would have to do this for every parameter which would make the total time complexity:
$$
O(P \cdot N^2)
$$
which is lowkey pretty bad.

<div class="ifig" data-fig="call-tree"></div>

#### Forward Mode Automatic Differentiation
Using forward mode differentiation would use the following approach. For each scene parameters of $\pi$, run a separate differential rendering simulation of the differential radiance equation to get a derivative image $\partial_{\pi_{j}}\mathbf{I}$, by the chain rule, and once every simulation is done combine all parameter gradients to form $\partial_{\pi} \mathbf{I}$ . In the end,  $\partial_{\pi} g$ would be obtained by: 
 $$
\partial_{\pi} g = \delta \mathbf{I} \cdot \partial_{\pi} \mathbf{I}= \underbrace{\frac{\partial g}{\partial \mathbf{I}}}_{\text{Requires }\mathbf{I}} \cdot \underbrace{\frac{\partial \mathbf{I}}{\partial \pi}}_{\text{Sim. per } \pi_{j}} = \frac{\partial g}{\partial \pi}
$$

> As stated, computing $\delta \mathbf{I}$ is the easy part as it is computed at the end of the forward pass. However, the computationally complex part of forward mode AD is actually computing $\partial_{\pi} \mathbf{I}$. 

Implementing it in code would look something like this:
```c++
// O(n) per parameter!
pair<float, float> forward_ad(vec3 ray, size_t depth) {
    if (depth == 0) return {0.0f, 0.0f};
    
    auto [next_ray, bsdf_value, bsdf_pdf_v] = sample_bsdf(ray);
    
    // 1 recursive call to compute both Li and dLi:
    auto [Li, dLi] = forward_ad(next_ray, depth-1);
    
    // compute primal exitant radiance
    float Lo = Le(...) + (Li * bsdf_value / bsdf_pdf_v);

    // compute dLo/dpi, referencing the differential radiance equation
    float dLo = dLe(...) + (dLi * bsdf_value / bsdf_pdf_v) +
                           (Li * d_fs / bsdf_pdf_v);
    return {Lo, dLo};
}
```

As seen from the code, it is really similar to the primal trace with the additional task of computing the gradients and propagating them forward along the way.

It would take $O(N)$ time to compute the necessary output and gradients per scene parameters, therefore the **bottleneck** is the number of scene parameters $P$. 
- Running Forward mode AD makes the total time complexity for the entire gradient $\partial_{\pi} L_{o}$ be $O(P \cdot N)$.

#### Reverse Mode AD - Radiative Backpropagation
Differentiable rendering ultimately requires computing the gradient of loss, $\partial_{\pi} g = \frac{\partial g}{\partial \pi}$. In reverse mode AD, this is obtained first via taking the scalar loss $\delta \mathbf{I} = \frac{\partial g}{\partial \mathbf{I}}$ and then backpropagating this through the renderer in **1 full path simulation** to get $\partial_{\pi} g$ for all parameters $\pi$ . 

For the total radiance accumulated over the light path, each light bounce contributes $L_{i}(\mathbf{x}, \omega_{i}) \cdot f_{s}(\mathbf{x}, \omega_{o}, \omega_{i})$. Let's represent this contribution for a single bounce as $L_o$. We can now draw a computation graph of a single light bounce:

![[bounce-graph.tex|380]]

Now due to our previous reasoning that the output $L_o$ is simply input to another light bounce of the path, we can continue the computation graph to extend it:

<div class="ifig" data-fig="comb-graph"></div>

This computational graph shows all the intermediate primal expressions and values. If we were to backpropagate for the adjoint pass, we are going to end up somewhere in the computational graph with adjoint value $\delta L_{o}$ coming from upstream nodes, and having nodes of form:
$$
L_{o} = L_{i}^{'\dots'} \cdot f_{s}^{'\dots '}
$$
Therefore its gradient expression is:
$$
\partial_{\pi} L_{o} = \partial_{\pi}L_{i}^{'\dots'} \cdot f_{s}^{'\dots'} + L_{i}^{'\dots'} \cdot \partial_{\pi} f_{s}^{'\dots'}
$$
We can compute the 2 adjoints of this phase of the computational graph as:
$$
\delta L_{i}^{'\dots'} = \delta L_{o} \cdot \frac{\partial L_{o}}{\partial L_{i}^{'\dots'}} = \delta L_{o}  \cdot f_{s}^{'\dots'}
\\ \\
\delta f_{s}^{'\dots'} = \delta L_{o} \cdot \frac{\partial L_{o}}{\partial f_{s}^{'\dots'}} = \delta L_{o} \cdot L_{i}^{'\dots'}
$$
In the computational graph, this means that each bounce has 2 adjoints. Notice that $f_s$ directly gives scene parameters, as it literally is a function of scene parameters and is not recursive and doesn't depent on any more expressions. Therefore, we can get $\delta \pi_{j}$ regarding this bounce directly from it:
$$
\delta \pi_{j} = \frac{\partial g}{\partial \pi_{j}} = \frac{\partial g}{\partial f_{s}} \cdot \frac{\partial f_{s}}{\partial \pi_{j}} = \delta f_{s} \cdot \frac{\partial f_{s}}{\partial \pi_{j}} = \delta L_{o} \cdot L_{i} \cdot \frac{\partial f_{s}}{\partial \pi_{j}}
$$
Therefore, on each bounce we get a constant time computation of scene parameters (as $f_s$ is known for each material and getting $\partial f_{s} / \partial \pi_{j}$ only requires a simple differentiation of $f_s$ w.r.t $\pi_j$ ) for the $\delta f_s$ adjoint. 

> Note that the only "unknown" part of computing $\delta \pi_j$ is $L_i$. Computing $L_i$ is the tricky part, and as shown below, Nimier-David et al. did another pass of $\texttt{primal}$ to obtain it, but this paper (again, as shown below) does another trick to completely eliminate the use of primal.

However, the other adjoint $\delta L_i$ is still not a direct expression involving scene parameters, and depends on previous bounces. Therefore, we take $\delta L_i$ to be the next "upstream adjoint" for the parent nodes of the computational graph and backpropagate it.

<div class="ifig" data-fig="comb-adjoint"></div>

Typical RB implementation is as follows:
```c++
float deltaPi = 0.0;
// returns dL/d parameters and probably obtains grad of loss wrt params by:
//    dg/dparams = dg / dLo * radiative_backprop_adjoint(...)
void radiative_backprop_adjoint(vec3 ray, float deltaL, size_t depth) {
    if (depth == 0) return;
	// sample_bsdf does roughly the following:
    // 1. generate 2 uniform random numbers
    // 2. sample a new (random) direction `next_ray`
    //     - inverse transform to sample brom bsdf_pdf(w_j) (importance sampling)
    // 3. evaluate the BSDF with pos, ray, and next_ray to get bsdf_value
    // 4. also return bsdf_pdf = bsdf_pdf(next_ray)
    auto [next_ray, bsdf_value, bsdf_pdf_v] = sample_bsdf(/* pos */, ray);
    // We STILL need primal Li!
    auto Li = primal(next_ray, depth - 1); 
    // Backpropagate into this surface's parameters
    auto deltaFs = deltaL * Li;
    deltaPi += backward_grad(bsdf_value, deltaFs / bsdf_pdf_v);
    // Bounce adjoint radiance to next surface
    next_deltaL = deltaL * (bsdf_value / bsdf_pdf_v);
    // Recurse to next ray in the path
    radiative_backprop_adjoint(next_ray, next_deltaL, depth - 1);
}
```

Here, $\texttt{primal}$ gives the $L_i$ needed to compute $\delta f_{s} = \delta L_{o} \cdot L_{i}$. Then, this $\delta f_s$ is divided by `bsdf_pdf_v` (for being a Monte Carlo estimation), and $\texttt{backward\_grad}$  calculates $z = \partial f_{s} / \partial \pi_{j}$ and returns $\delta \pi_{j} = \delta f_{s}/ \texttt{bsdf\_pdf\_v} \cdot z$. 

We also set $\texttt{next\_deltaL} = \delta L_{o} \cdot (f_{s}/ \texttt{bsdf\_pdf\_v})$ to achieve backpropagation.

> This paper's aim is to reduce the huge memory requirement and avoid storing the AD graph and primal values in the forward pass.

### Paper's Method
Authors set a certain seed for a uniform random number generator to run a regular forward pass of path tracing. For the forward pass, they caculate the total amount of radiance $L$ accumulated by the path. Then they perform a second adjoint pass with the same random number generator seed, therefore visiting the same sequence of vetices. This same-seeded adjoint pass allows a precise reconstruction of the incident illumination at each path vertex.

This results in constant time memory usage compared to huge memory requirements of coventional AD methods. This is due to the fact that the gradients are not stored in memory, but rather computed on the fly in the second adjoint pass.

#### Forward Pass
The authors show an iterative forward pass that is mathematically described as:
$$
L_{o} = \sum_{k=0}^N L_{e,k} \beta_{k}, \quad \beta_{k} = \prod_{i=0}^{k-1} \frac{f(\mathbf{x}, \omega_{o}, \omega_{i}) \cos \theta_{i}}{p(\mathbf{x}, \omega_{i})}
$$
Here is the standard path tracer forward pass pseudocode the authors show:
```c++
float sample_path(vec3 ray) {
    float L = 0.0, B = 1.0;
    for (int i = 0; i < N; i++) {
        L += B * Le(...);
        auto [next_ray, bsdf_value, bsdf_pdf_v]  = sample_bsdf(/* pos */, ray);
        B *= bsdf_value / bsdf_pdf_v;
        ray = next_ray;
    }
    
    return L;
}
```

#### Adjoint Pass
Radiative Backpropagation used physical reversibility to utilize the fact that $L_i$ is the output radiance $L_o$ of the previous bounce. The authors in this paper recognize that computing $L_i$ becomes easier if we replay the light path in the same direction as the forward pass, but using the output radiance as start and subtracting each path's contribution to it as light bounces to compute $L_i$. Their adjoint pass is as follows:

```c++
float deltaPi = 0.0f;

void radiative_backprop_adjoint(vec3 ray, float L, float deltaL, size_t depth) {
    float throughput = 1.0f;
    for (size_t i = 0; i < depth; i++) {
        L -= throughput * L_e(...);
		// sample_bsdf does roughly the following:
	    // 1. generate 2 uniform random numbers
	    // 2. sample a new (random) direction `next_ray`
	    //     - inverse transform to sample brom bsdf_pdf(w_j) (importance sampling)
	    // 3. evaluate the BSDF with pos, ray, and next_ray to get bsdf_value
	    // 4. also return bsdf_pdf = bsdf_pdf(next_ray)
	    auto [next_ray, bsdf_value, bsdf_pdf_v] = sample_bsdf(/* pos */, ray);
	    
	    deltaPi += backward_grad(bsdf_value, deltaL * L / bsdf_value);
	    throughput *= bsdf_value / bsdf_pdf_v;
    }
}
```

The idea is really similar to radiative backpropagation, with $\texttt{backward\_grad}$ and $\texttt{sample\_bsdf}$ functions being the exact same.

However, the difference is that this is an iterative version, and instead of iterating backwards from the light path, it iterates in the same direction as the forward pass.

> This is actually why the paper is called **path replay** backpropagation, as they literally use the same random seed of the monte carlo sampling to do the same random walk for the adjoint pass to compute $L_i$ more efficiently.

They start with the result of the forward pass $L_o$, and for each iteration (i.e. each bounce) they subtract $\texttt{throughput} \cdot L_{e}$. 

Remember that forward pass finished with the following computed radiance: 
 $$
L_{o} = L_{e,0} + w_{0}L_{e,1}+w_{0}w_{1}L_{e,2} + \dots
$$

The first iteration subtracts $1 \cdot L_{e,0}$ (ie contribution of the first bounce) making:
$$
L - L_{e,0} = w_{0}L_{e,1} + w_{0}w_{1}L_{e,2} + w_{0}w_{1}w_{2}L_{e,3} + \dots = w_{0} \underbrace{\big( L_{e,1} + w_{1} L_{e,2} + w_{1}w_{2}L_{e,3} + \dots \big)}_{\text{can be viewed as }L_{1}}
$$
When in $\texttt{backward\_grad}$ they multiply $\delta L \cdot L / \texttt{bsdf\_value}$, they essentially set:
$$
\delta f_{s} = \delta L_{o} \cdot \frac{w_{o}L_{1}}{f_{s}} = \delta L_{o} \cdot \frac{\frac{f_{s}}{\texttt{bsdf\_pdf\_v}}L_{1}}{f_{s}} = \delta L_{o} \cdot \frac{L_{1}}{\texttt{bsdf\_pdf\_v}}
$$
Intuitively, $L_1$ is the incident radiance coming from the rest of the path hence is the expression for $L_i$ for the current bounce, correctly achieving $\delta f_{s} = \delta L_{o} \cdot L_{i}$.
### Summary of Gradient Computation Methods

| Method                                          | Time Complexity  | Memory             | Notes                                                                                     |
| ----------------------------------------------- | ---------------- | ------------------ | ----------------------------------------------------------------------------------------- |
| Naive Solver                                    | $O(P \cdot N^2)$ | $O(1)$ (iterative) | Really the worst one                                                                      |
| Forward Mode AD                                 | $O(P \cdot N)$   | $O(1)$             | Unusable when $P$ is large (which is often the case)                                      |
| Radiative Backpropagation (Nimier-David et al.) | $O(N^2)$         | $O(1)$             | Spawns a nested `primal()` trace at every bounce to get intermediate primal values $L_i$. |
| Path Replay Backpropagation                     | $O(N)$           | $O(1)$             | Good                                                                                      |

