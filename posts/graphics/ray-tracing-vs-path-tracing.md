Ray tracing and path tracing are 2 common techniques used in computer graphics to render a scene. Most of AAA games use ray traced techniques, such as ray traced reflections, to achieve impressive graphics while still being in real-time. 
### Ray Tracing
The classical ray tracing algorithm is the Whitted-style ray tracing which was introduced by Turner Whitted in 1980. The main idea is that we recursively trace reflection and refraction rays, and on each hit we shoot shadow rays to light sources.

> In real life, light travels from light sources to objects to the camera, however most of the photons emitted by light sources never reach out to the camera anyway, therefore simulating it would be practically inefficient.

The algorithm generates a ray originating from the camera that passes through every pixel in the screen. The color at an intersection of the ray with an object is calculated by color factors such as ambient, diffuse, specular, reflection, and refraction.

```c++
for (int y = 0; y < height; y++) {
    for (int x = 0; x < width; x++) {
        Ray ray = camera.generateRay(x, y);
        buffer[y][x] = trace(ray); // generates the Color for that pixel
    }
}
```

However, reflection and refraction needs recursively traced rays to render further details. On each reflective and refractive surface, we recursively call the ray tracing function to get the color of the reflected ray in the reflected direction.

For example, for reflection we have to compute the reflected ray's direction and then trace that ray to get the final color contribution of it.
```c++
Vec3 reflectedDirection = /* ... */ ;
Ray reflectedRay {/* position */, reflectedDirection };
Color reflection = material.reflectivity * trace(reflectedRay, depth-1);
```

SImilarly, for refractive surfaces we trace the rays with the ray with the changed direction that passes through the surface.

Some surfaces (like glass) do exhibit for reflactive and refrective properties, in which we have to trace 2 rays, both for reflection and refraction.

The ray generations can be modeled as a tree:

![[ray-tree.tex]]


Assuming every ray-object intersection produces a both a reflected and a refracted ray (hence every surface having reflection and refraction properties), and ignoring shadow rays, with a maximum bounce depth $\mathcal{D}$, the number of rays in the scene for a single pixel can grow as:
$$
1 + 2 + \dots + 2^\mathcal{D} = 2^{\mathcal{D}+1} - 1
$$
making the total cost of complexity $O(2^{\mathcal{D}})$. However, in practice not every surface is reflective and refractive, but this complexity gives the upper bound.

### Diffuse Surfaces & Microfacets
However, ray tracing has certain problems that break photorealistic images. Classical Whitted ray tracing evaluates **direct illumination** and reflection/refraction. Direct illumination is the light that reaches the object without any prior bounce. However, in reality a phenomenon called **color bleeding** occurs in which colors reflected from **diffuse** surfaces contribute to colors of nearby objects.

Diffuse surfaces have microscopic bumps, fibers or grains with each tiny patch facing a slightly different direction. This means that when parallel beam of light hits this bumpy landscape, each ray reflects cleanly off its own tiny facet, but since all those facets point in random directions, the outgoing rays spray out like a fan instead of staying together.


<div class="ifig" data-fig="microfacets"></div>

Therefore, diffuse surfaces scatter light in *all directions*. This has certain implications for ray tracing.
- With classical ray tracing, recursively evaluating all the light arriving from surrounding diffuse surfaces would be computationally expensive, as the ray tree is already quite expensive to compute.

To achieve photorealistic results, all the light arriving at a surface from its surroundings (like a hemisphere) should be considered. This is computed via the rendering equation that models an opaque reflecting surface:
$$
L_{o}(\mathbf{x}, \omega_{o}) = L_{e}(\mathbf{x}, \omega_{o}) + \int_{\Omega^+} L_{i}(\mathbf{x}, \omega_{i}) \ f_{r}(\mathbf{x}, \omega_{i}, \omega_{o}) \ d \omega_{i}^{\bot}
$$
The integral domain is $\Omega^+$. This domain is the infinitely many directions above the surface, which is described as:
$$
\Omega^+ = \{ \omega \in S^2 \ : \ \mathbf{n} \cdot \omega > 0 \}
$$
Modelling this domain with ray tracing is therefore very expensive. In fact, this entire domain is estimated rather than truly computed via Monte Carlo methods.

### Path Tracing
> I suggest you read the [[Monte Carlo Integration & (Differentiable) Rendering]] notes to understand Monte Carlo estimators.

Path tracing instead tries to estimate the entire domain, and the entire series of light bounces & operators introduced in [[Rendering Equation & Convergence Analysis]]. It does so by introducing a probability density over directions as:
$$
L_{o} = L_{e} + \mathbb{E}_{{w_{i}} \sim p} \big[ \frac{f_{r}(\mathbf{x}, \omega_{i}, \omega_{o}) L_{i}(\mathbf{x}, \omega_{i}) \ \cos \theta_{i}}{p(\omega_{i})} \big]
$$
And then representing the exitant radiance estimator as:
$$
\hat{L_{o}} = L_{e} + \frac{1}{N}\sum_{j=1}^N \frac{f_{r}(\mathbf{x}, \omega_{j}, \omega_{o}) L_{i}(\mathbf{x}, \omega_{j}) \ \cos \theta_{j}}{p(\omega_{j})}
$$
Path tracing randomly samples directions and averages the weighted combinations instead of evaluating every possible incoming light direction.

This technique is actually called path tracing as for each sample, each intersection generates only 1 recursively traced continuation ray instead of the wide call tree of ray tracing. Path tracing's call tree instead looks linear (like a linked list), creating a *path* of rays instead of a *tree* of rays.

<div class="ifig" data-fig="path-samples"></div>


#### Iterative Version & Path Throughput
To avoid deep call stacks due to recursion in path tracing, we can form an iterative version of the algorithm.

If we randomly sample a single continuation ray per bounce, the estimator becomes:
$$
\begin{align*}
\hat{L}_{o} &= L_{e,0} + \frac{f_{r}(\mathbf{x}, \omega_{i}, \omega_{o})  \ \cos \theta_{i}}{p(\omega_{i})} \hat{L}_{i}(\mathbf{x}, \omega_{i}) \\
&=L_{e,0} + W_{0} \hat{L}_{1}
\end{align*}
$$
with the bounce weight defined as:
$$
W =\frac{f_{r}(\mathbf{x}, \omega_{i}, \omega_{o})  \ \cos \theta_{i}}{p(\omega_{i})}
$$
This can be expanded further:
$$
\begin{align*}
\hat{L}_{o} &= L_{e,0} +W_{0} (L_{e,1} + W_{1} \hat{L}_{2}) \\
&= L_{e,0} +W_{0} (L_{e,1} + W_{1} (L_{e,2} + W_{2}\hat{L}_{3})) \\
&= \dots \\
&= L_{e,0} + W_{0}L_{e,1} + W_{0}W_{1}L_{e,2} + \dots \\
&= \sum_{k=0}^{D} L_{e,k}\ \big[ \prod_{m=0}^{k-1} W_{m}\big]
\end{align*}
$$
The product term of weights are called the **path throughput**:
$$
\beta_{k} = \prod^{k-1}_{m=0} W_{m}
$$
with initial throughput $\beta_0 = 1$.

Then the radiance estimator becomes:
$$
\hat{L}_{o} = \sum_{k=0}^D \beta_{k}L_{e,k}
$$
which allows for an iterative implementation.