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

##### Monte Carlo Methods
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

#### Radiative Backpropagation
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

##### Differential Scattering Equation
Nimier-David et al. applies the gradient with respect to $\pi$:
$$
\begin{align*}
\partial_{\pi}L_{o}(\mathbf{x}, \mathbf{\omega})=\partial_{\pi}L_{e}(\mathbf{x}, \mathbf{\omega}) + &\int_{S^2} f_{s}(\mathbf{x}, \mathbf{\omega}, \mathbf{\omega'})\ \partial_{\pi}L_{i}(\mathbf{x}, \mathbf{\omega'})\\&+L_{i}(\mathbf{x}, \mathbf{\omega'}) \ \partial_{\pi}f_{s}(\mathbf{x}, \mathbf{\omega}, \mathbf{\omega'})\ \text{d} \mathbf{\omega'}^{\bot}
\end{align*}
$$
This equation is another kind of energy balance that now involves *differential radiance* $\partial_{\pi} L_i$, $\partial_{\pi}L_{e}$, and $\partial_{\pi}L_{o}$.

This differential radiance satisfies the following properties:
1. Differential radiance is emitted when the primal emission $L_e$ depends on $\pi$.
2. Ordinary radiance generates differential radiance when it interacts with objects, whose BDSF depends on $\pi$
3. Finally, once created, differential radiance satters like ordinary light

Nimier-David et.al follows the reverse mode differentiation approach to calcualte $\partial_{\pi} g$, they:
- Start with a single gradient image $\delta \mathbf{I}$ encoding $\frac{\partial g}{\partial \mathbf{I}}$
- Solve the differential scattering equation in reverse mode (by exploiting the reciprocity of the scattering and transport operators)

The entire process is explained below.
##### Forward Pass (Primal Trace)
The forward renderer takes scene parameters $\pi$ and renders an RGB image $\mathbf{I}$. This is the resulting 2D image computed from the 3D scene, hence this is a forward problem.

Once the 2D forward pass is rendered, the objective (loss) function $g$ is used to evaluate the error $\mathcal{L} = g(\mathbf{I})$. With simple $g$ functions such as MSE, loss can be represented as 
$$
\mathcal{L} = g(\mathbf{I}) = \frac{1}{2} || \mathbf{I} - \mathbf{I}_{\text{ref}} ||^2_{2}
$$
Once $g$ is also defined, taking $\delta \mathbf{I}$ is relatively easy as it is a single step operation. In the $\mathcal{L}$ case defined above, it would simply equal to $\delta \mathbf{I} = \mathbf{I} - \mathbf{I}_{\text{ref}}$.
##### Reverse Pass (Adjoint Trace)
Differentiable rendering ultimately requires computing the gradient of loss, $\partial_{\pi} g = \frac{\partial g}{\partial \pi}$. This is obtained first via taking $\delta \mathbf{I} = \frac{\partial g}{\partial \mathbf{I}}$ and then backpropagating this through the renderer in **1 simulation** to get $\partial_{\pi} g$ for all parameters $\pi$ at once. This obviously requires storing the calculated gradients at forward pass in memory to easily compute gradients without doing separate simulations in the backward pass.
> This paper's aim is to reduce the huge memory requirement and avoid storing the AD graph.

> Using forward mode differentiation would instead use the following approach. For each scene parameters of $\pi$, a separate differential rendering simulation of the differential radiance equation would be done to get a derivative image $\partial_{\pi}\mathbf{I}$, and then $\partial_{\pi} g$ would be obtained by: 
> $$
> \partial_{\pi} g = \delta \mathbf{I} \cdot \partial_{\pi} \mathbf{I}= \underbrace{\frac{\partial g}{\partial \mathbf{I}}}_{\text{Requires }\mathbf{I}} \cdot \underbrace{\frac{\partial \mathbf{I}}{\partial \pi}}_{\text{Sim. per } \pi_{j}} = \frac{\partial g}{\partial \pi}
> $$
> As stated, computing $\delta \mathbf{I}$ is relatively easy once the forward pass is done and $\mathbf{I}$ is obtained. However, the computationally complex part of forward mode differentiation is computing $\partial_{\pi} \mathbf{I}$ .

However, 2 issues become apparent with the reverse mode approach.
##### Problem 1: Quadratic Time per Path
The original rendering equation had only 1 unknown, which is the ordinary incident radiance $L_i$. The differential rendering equation, however, also references this ordinary incident radiance $L_i$, in addition, it also references the differential radiance $\partial_{\pi} L_i$. Therefore, solving for $\partial L_o$ requires solving for $L_i$ along the way as well.

```c++
float primal(vec3 ray, size_t depth) {
    if (depth == 0) return 0;
    // hit surface and get next_ray which is 1 ray trace
    auto [next_ray, bsdf_value] = sample_bsdf(...);
    // 1 recursive call:
    return Le(...) + primal(next_ray, depth-1) * bsdf_value;
}
```
Therefore, a path of depth $N$ costs $N$ ray traces.

The differential rendering function would look like the following recursive function:
```c++
float diff(vec3 ray, size_t depth) {
    if (depth == 0) return 0;
    // hit surface and get next ray which is 1 ray trace
    auto [next_ray, bsdf_value] = sample_bsdf(...);
    // 2 recursive calls:
    auto dLi = diff(next_ray, depth-1);  // differential incident radiance
    auto Li = primal(next_ray, depth-1); // ordinary incident radiance
    return dLe + (dLi * bsdf_value) + (Li * d_fs);
}
```
This recursive `diff` function costs $O(N^2)$ hence has quadratic growth in the amount of computation as maximum path length $N$ increases.


<div class="ifig" data-fig="call-tree"></div>
