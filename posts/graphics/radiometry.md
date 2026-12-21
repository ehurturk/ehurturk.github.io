> NOTE: The content here is mainly adapted from pbr-book.org and serves as notes for me to read in the future to remind me of some terms.

Radiometry provides a set of ideas and mathematical tools to study light properties. These properties of light are in general light propagation and reflection.

> Radiometry was not originally derived from first principles using the physics of light. It was developed on an abstract framework of light based on particles that are flowing through space.

Some assumptions can be made for the description of light, such as geometric optics. This assumption implies the folowing properties of light:
1. **Linearity**: combined effect of 2 inputs in an optical system is always equal to the sum of the effects of each of the inputs individually.
2. **Energy conservation**: Sum of the energies of scattered lights from a surface never exceeds the initial light that is scattered
3. **Steady state**: Light in the environment is assumed to have reached equilibrium such that its radiance distribution is not changing over time.


Let's start with basic radiometric quantities.

## Radiometric Quantities
### Energy
Energy is contained in photons, which have particular wavelengths and are sources of illumination.

It is measured as:
$$
Q = \frac{hc}{\lambda}
$$
in which $h$ is the Planck's constant and $c$ is the speed of light, and $\lambda$ is the wavelength.

### Flux
Radiant flux (also known as power) is the total amount of energy passing through a region of space per unit time, which is defined as:
$$
\Phi = \lim_{ \Delta t \to 0 } \frac{\Delta Q}{\Delta t}  = \frac{dQ}{dt}
$$
We can find the total energy by integrating flux:
$$
Q = \int \Phi(t) \ dt
$$
### Irradiance
Measurements of flux require an area over which photons per time is being measured. With a finite area $A$ we can define the average density of power over the area by
$$
E = \frac{\Phi}{A}
$$
This is called the *irradiance* which is the area density of flux arriving at a surface with a finite area of $A$.

#### Example Case
For a point light, in which the light is propagated as spheres that surround the light (as shown in the picture below), the irradiance at a point on the outer sphere is less than the irradiance at a point on the inner sphere as the surface area is larger.
![[Pasted image 20261216142307.png|216]]
Therefore, the irradiance for a point light can be described as:
$$
E = \frac{\Phi}{4\pi r^2}
$$
<div class="ifig" data-fig="point-light"></div>

Irradiance can be defined more generally as:
$$
E(p) = \frac{d\Phi(p)}{dA}, \ \ \text{similarly} \ \ \Phi=\int_{A}E(p) \ dA
$$
which is the derivative of power (flux) with respect to the area at a point $p$.

### Radiant Intensity
Radiant intensity is the measure of radiant flux emitted, reflected, transmitted or received per unit angle.

In other words, it tells how concentrated radiation is in a particular set of directions, most often used when treating a source roughly as a point source fram from the scene.

If the total power (flux) $\Phi$ spreads over a full sphere (over $4 \pi$ sr) of directions, then $I_e$ is defined as $I_e = \Phi / 4\pi$. In general, it is defined as:
$$
I = \frac{d\Phi}{d \omega}, \ \ \text{similarly} \ \ \Phi =\int_{\Omega} I(\omega)\ d\omega
$$
where $d\omega$ is defined as the solid angle in which $\omega$ is a 3D unit vector.

> A solid angle $d \omega$ is the surface area a 3D cone cuts out on a unit sphere. It is represented as
> ![[Pasted image 20261216153355.png|170]]
> It is mainly the 3D version of a regular angle, and it measures how big an object or cone of rays looks from a specific point in space. A solid angle divides the surface area $A$ projected onto an imaginary unit sphere centered at that point by the radius squared:
> $$
> \Omega = \frac{A}{r^2}
> $$
> A sphere's surface area is $4 \pi r^2$ , therefore the entire sphere of all possible 3D directions has a total solid angle of $4\pi$ steradians.

<div class="ifig" data-fig="solid-angle"></div>


Intensity is only meaningful for point light sources, as $I(\omega)$ only depends on the direction $\omega$. It has no position variable $p$ or no surface area notion. For an infinitesimal point light, all photons originate from one exact 3D point, so a ray's direction $\omega$ uniquely identifies it.

For area lights, photons can leave from different points accross the finite surface area $A$, therefore knowing only the direction $\omega$ isn't enough. Once the light's position $p$ on the surface and the direction $\omega$ is combined, the spatial density (**radiance**) is obtained.

### Radiance
With irradiance, we got power per area at a point $p$. With intensity, we got power per solid angle. Both of these could be combined to form the definition of variance: it is the flux density per unit projected area and per unit solid angle.

The formal definition of radiance can be given as:
$$
L(p, \omega) = \frac{dE_{\omega}(p)} {d\omega }
$$
where recall that $E_{\omega}$ is irradiance at the surface that is perpendicular to the direction $\omega$.

Therefore, radiance is only measured with respect to the perpendicular irradiance, and eliminates the irradiance incident at the surface $p$ lies on.

We can use the definition of irradiance ($E_{\omega} = \frac{d\Phi}{dA}$ ) to further define radiance in terms of flux:
$$
L(p, \omega) = \frac{d^2\Phi}{d\omega \ dA^{\bot}}
$$
where $A^{\bot} = A \cos \theta$ is the project area.

Again, we can then integrate the radiance with respect to the solid angle to get irradiance:
$$
E(p) = \int_{\Omega}L(p, \omega)|\cos \theta| \ d \omega = \int_{\Omega} L(p, \omega) \ d \omega^{\bot}
$$
Visually, we are integrating the radiances of a point $p$ incident to all perpendicular components of unit directions $\omega$. Integrating over the direction space $\Omega$ gives us a hemisphere which is the irradiance.
![[irradiance-hemisphere.tex|448]]
Radiance is the most fundamental quantity, as once we know the radiance $L(p, \omega)$, we can integrate it over all directions to get irradiance $E(p)$, and then integrate it over the area again to get the flux $\Phi$.

> Radiance is constant along a ray in empty space, i.e. it doesn't decrease with distance as a ray travels through empty space. Imagine looking at a uniformly glowing wall and then walking twice as far back $2r$. As we walk back, any single spot on the wall sends $1/4$ as much light into our eyes, but the visible area inside a fixed cone grows by $4 \times$, as a single pixel in the camera (our eyes, or the solid angle $d \omega$) now covers a patch of the wall that is $2\times$ wider and $2\times$ taller, which is $4\times$ the area. Therefore, the effect cancels out.

<div class="ifig" data-fig="radiance-distance"></div>


Let's consider the surface now. A surface can phyically block, reflect, absorb or refract light so that the light field $L$ can jump abruptly the instant when the reference point along the surface changes. To deal with discontinuities, we can use one sided limits to represent step discontinuity:
$$
L^+(p, \omega) = \lim_{ t \to 0^+}  L(p+\mathbf{n}_{p}, \omega) \\
L^-(p, \omega) = \lim_{ t \to 0^-}  L(p+\mathbf{n}_{p}, \omega)
$$
The first one represents approaching point $p$ from the top ($+$) side (just above the surface) and the second one represents approaching point $p$ from the bottom ($-$) side (just below the surface).

We can instead use incident and exitant radiances to represent these one sided limits as the following.

Radiance can be scattered around a surface, due to reflective properties of the surface. An illustration is present below:
![[Pasted image 20261216160447.png|482]]

The left figure is the incident radiance $L_i$, which describes the distribution of radiance arriving at a point, and the right figure is the exitant radiance $L_o$ which gives the distribution of radiance leaving the point.

Therefore, $L_i (p, \omega)$ represents radiance arriving at $p$ and is used to replace $L^+$, and $L_o(p, \omega)$ represents the radiance leaving $p$ and is used to replace $L^-$.

The incident/exitant radiances and the one sided limits are thus connected further as:
$$
L_{i}(p, \omega) = \begin{cases} L^+(p, -\omega) & \omega \cdot n_{p} > 0 \\ L^- (p, -\omega) & \omega \cdot n_{p} < 0 \end{cases} 
\\
\\
L_{o}(p, \omega) = \begin{cases} L^+(p, \omega) & \omega \cdot n_{p} > 0 \\ L^- (p, \omega) & \omega \cdot n_{p} < 0 \end{cases} 
$$

![[incident-exitant.tex]]
## Surface Reflection

As light makes contact with the surface, the material and physical properties of the surface scatter the light and causes a reflection. The reflection can be modelled by studying the following distributions:
- Spectral distribution of the reflected light: wavelengths the surface reflects
- Directional distribution: how light spreads in its luminous intensity across different angles

There are more physically complex surfaces, such as translucent surfaces in which materials exhibit **subsurface light transport**. Inside those materials, light enters the surface at one point and exits the material some distance away.

We can have 2 abstractions to describe light reflection:
- **Bidirectional reflectance distribution function (BRDF)**
- **Bidirectional scattering surface reflectance distribution function (BSSRDF)**

### BRDF
BRDF is a function that describes the reflection of light from a surface. Consider the following setting:
![[brdf.tex|428]]
In this case, we would like to know how much radiance is leaving the surface in the direction $\omega_{o}$ ($L_{o}(p, \omega_{o})$) as a result of incident radiance along the direction $\omega_{i}$ ($L_{i}(p, \omega_{i})$). 

We can represent differetial irradiance at point $p$ as:
$$
d E(p, \omega_{i}) = L_{i}(p, \omega_{i})\cos \theta_{i} \ d\omega_{i}
$$
Due to this irradiance, a differential amount of radiance will be reflected in the direction $\omega_o$. The reflected differential radiance is proportional to the irradiance:
$$
d L_{o} (p, \omega_{o}) \propto dE(p, \omega_{i})
$$
This constant of proportionality is the surface's BRDF $f_r$ for particular directions $\omega_{i}$ and $\omega_{o}$:
$$
f_{r}(p, \omega_{o}, \omega_{i}) = \frac{dL_{o}(p, \omega_{o})}{dE(p, \omega_{i})} = \frac{dL_{o}(p, \omega_{o})}{L_{i}(p, \omega_{i}) \cos \theta_{i}\ d \omega_{i}}
$$
Physically based BRDFs have 2 important properties:
1. Reciprocity: $\forall w_{i}, w_{o} . \ f_{r}(p, \omega_{i}, \omega_{o}) = f_{r}(p, \omega_{o}, \omega_{i})$
2. Energy conservation: $\forall \omega_{o}:$
$$
\int_{H^2(n)} f_{r}(p, \omega_{o}, \omega) \cos \theta_{o} \ d\omega_{o} \leq 1
$$
> NOTE: There is also bidirectional transmittance distribution function (BTDF) which, similarly to BRDF, describes the distribution of transmitted light. From now on we can consider both BRDF and BTDF together as $f(p, \omega_{o}, \omega_{i})$ to call is generally BSDF (bidirectional scattering distribution function).

Now, we can rearrange the BRDF equation to form:
$$
dL_{o}(p, \omega_{o}) = f(p, \omega_{o}, \omega_{i}) L_{i}(p, \omega_{i}) |\cos \theta_{i}| \ d \omega_{i}
$$
and we can then integrate it over the sphere of incident directions around $p$ to compute the outgoing radiance in direction $\omega_o$ due to the incident illumincation at $p$ from all directions:
$$
L_{o}(p, \omega_{o}) = \int_{S^2}f(p, \omega_{o}, \omega_{i}) \ L_{i}(p, \omega_{i})\  |\cos \theta_{i}| \ d \omega_{i}
$$
This is the part of the rendering equation, without the static radiance emitted part.

