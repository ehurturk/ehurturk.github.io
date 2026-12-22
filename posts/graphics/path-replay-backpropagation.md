> This paper is https://d38rqfq1h7iukm.cloudfront.net/media/papers/Vicini2021PathReplay.pdf, and authors talk about **Path Replay Backpropagation** in which they provide an algorithm to have constant time memory with liner time complexity for differentiable rendering.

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

#### Conventional Reverse Mode AD
Differentiable rendering ultimately requires computing the gradient of loss, $\partial_{\pi} g = \frac{\partial g}{\partial \pi}$. In reverse mode AD, this is obtained first via taking the scalar loss $\delta \mathbf{I} = \frac{\partial g}{\partial \mathbf{I}}$ and then backpropagating this through the renderer in **1 full path simulation** to get $\partial_{\pi} g$ for all parameters $\pi$ . This is done via the following algorithm:
1. In the forward pass, store each intermediate primal value expressions in the memory as $v_i$.
2. Start with the end expression ($v_{f} = \mathbf{I}$) and compute the adjoint $\delta v_{f} = \frac{\partial g}{\partial \mathbf{I}}$
3. For each backward bounce, compute $\delta v_{k} = \delta v_{k+1} \cdot \frac{\partial v_{k+1}}{\partial v_{k}} = \frac{\partial g}{\partial v_{k}}$.
	- Note that this requires accesing the intermediate primal expressions that are stored in memory to compute the partial derivative.
4. Go all the way until the initial scene parameters are reached, ie achieve $\delta \pi = \delta v_{1} \cdot \frac{\partial v_{1}}{\partial \pi} = \frac{\partial g}{\partial \pi}$ where $\pi$ are considered $v_0$.

Conventional reverse mode ADs have to store every intermediate primal value from every bounce in memory during the forward pass which requires insane memory requirements.
#### Radiative Backpropagation (Nimier-David et al.)
Nimier-David et al.'s implementation of radiative backpropagation implements computing $\partial_{\pi} L_{o}$ in reverse mode by starting with the adjoint $\delta L_{o} = \frac{\partial g}{\partial L_{o}}$. The paper denotes the adjoints as: $\delta v = \frac{\partial g}{\partial v}$ . 

Radiative Backpropagation (RB) does not store all primal expressions $v_i$ in memory, instead, it walks from the camera with $\delta L$ and recomputes the primal values $L_{i} = \texttt{primal}(\dots)$ at every bounce, giving $O(1)$ memory but $O(N^2)$ time.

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
    deltaPi += backward_grad(bsdf_value, deltaL * Li / bsdf_pdf_v);
    // Bounce adjoint radiance to next surface
    next_deltaL = deltaL * (bsdf_value / bsdf_pdf_v);
    // Recurse to next ray in the path
    radiative_backprop_adjoint(next_ray, next_deltaL, depth - 1);
}
```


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
    }
    
    return L;
}
```

#### Adjoint Pass
This pass has the purpose of backpropagating adjoint radiance $\delta L = \frac{\partial g}{\partial L}$. 

TODO
### Summary of Gradient Computation Methods

| Method                                          | Time Complexity  | Memory             | Notes                                                                                     |
| ----------------------------------------------- | ---------------- | ------------------ | ----------------------------------------------------------------------------------------- |
| Naive Solver                                    | $O(P \cdot N^2)$ | $O(1)$ (iterative) | Really the worst one                                                                      |
| Forward Mode AD                                 | $O(P \cdot N)$   | $O(1)$             | Unusable when $P$ is large (which is often the case)                                      |
| Conventional Reverse Mode AD                    | $O(N)$           | $O(N)$             | Requires storing intermediate primal values $L_i$ in memory                               |
| Radiative Backpropagation (Nimier-David et al.) | $O(N^2)$         | $O(1)$             | Spawns a nested `primal()` trace at every bounce to get intermediate primal values $L_i$. |
