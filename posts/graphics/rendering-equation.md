> I strongly suggest you read [[Introduction to Radiometry & Surface Reflection]] before reading these notes as these notes build on ideas introduced in that section.
## The Rendering Equation

Everything combines in this central rendering equation that connects the concepts seen before:
$$
L_{o}(\mathbf{x}, \omega_{o}) = L_{e}(\mathbf{x}, \omega_{o}) + \int_{\Omega^+} L_{i}(\mathbf{x}, \omega_{i}) \ f_{r}(\mathbf{x}, \omega_{i}, \omega_{o}) \ d \omega_{i}^{\bot}
$$
This equation has the following parts:
- $L_o(\mathbf{x}, \omega_o)$: outgoing radiance
- $L_{e}(\mathbf{x}, \omega_{o})$: static radiance the surface emits
- $L_i(\mathbf{x}, \omega_{i})$: incoming radiance (possibly from bounces from other surfaces)
- $f_r(\mathbf{x}, \omega_{i},\omega_{o})$: BRDF

In fact, this equation is recursive. The incoming radiance could possibly be represented as the outgoing radiance belonging to other surfaces, which are in turn represented by the same equation. This is due to the fact that $L_i(\mathbf{x}, \omega_{i})$ is the incident radiance at point $\mathbf{x}$ with direction $\omega_i$. 

## Light Transport Operators

#### Hilbert Spaces
Light transport operators are generally defined in **Hilbert spaces** in Computer Graphics, although the Hilbert space restrictions are sometimes relaxed to **Banach spaces** or **measure spaces** (e.g. to have valid representations of Dirac delta functions that is undefined in Hilbert spaces).

As light fields like radiance are continuous functions over surfaces and directions, they are infinite dimensional vectors. By defining light transport on a Hilbert space, we get nice geometric properties. 

Essentially, Hilbert spaces are **abstract**, **complete**, **normed** vector spaces with the notion of an inner product which allows the length and angle to be measured.

> Note: I kinda ignore the complex number requirements of Hilbert spaces here 
###### Inner Product
The inner product is defined to have these requirements:
1. Symmetric: $\langle y, x \rangle = \langle x, y\rangle$
2. Linear in first argument: $\langle ax_{1}+bx_{2}, y \rangle = a \langle x_{1}, y \rangle + b \langle x_{2} , y\rangle$.
3. Positivie definiteness: $\langle x, x \rangle > 0 \ \ (\text{if } x \neq 0)$.
###### Norm & Distance
The L2 norm is defined as $||x|| = \sqrt{ \langle x, x \rangle }$. The distance between 2 points in $\mathcal{H}$ is also defined in terms of the norm by $d(x, y) = ||x-y|| = \sqrt{ \langle x-y, \ x-y\rangle }$. An important property is that Cauchy-Schwarz inequality holds, which asserts $|\langle x, y \rangle| \leq ||x|| \ ||y||$.

#### Linear Operators
> Note that I am not really familiar with this topic and I only explored the integral linear operator, but I found it cool and I am taking notes but it is best to verify these, I am mainly reading these from this paper: https://inria.hal.science/hal-05407513/file/soler_subr_2025.pdf and https://en.wikipedia.org/wiki/Integral_linear_operator. 
###### Norm & Convergence of Linear Operators
Soler & Subr defines linear operators on Hilbert spaces $\mathcal{H}$ due to reasons explained above. They also consider bounded linear operators for which the supremum exists. The **operator norm** of bounded linear operators is given by:
$$
||A|| = \sup \{ ||Ax||, \ ||x|| \leq 1 \}
$$
We use this operator norm when we talk about norms on operators from now on.

Sequence of linear operators $\{\mathbf{A}_{n} \}$ also converge to an opeartor $\mathbf{A}$ when:
$$
\lim_{ n \to \infty } ||\mathbf{A} - \mathbf{A}_{n} || = 0
$$
###### Integral (Linear) Operator
An integral (linear) operator $\mathbf{A}: \mathcal{H} \to \mathcal{H}$ is defined as an integral operator if:
$$
\forall f \in \mathcal{H} \ \ \ (\mathbf{A}f)(\mathbf{x}) = \int_{S} \kappa(\mathbf{x}, \mathbf{y}) f(\mathbf{y}) \ d \mathbf{y}
$$
where $\kappa(\mathbf{x}, \mathbf{y})$ is the integration kernel.
> This might need more information but I guess this is all I need to know for now?

#### Light Transport Operators
###### Reparameterization Operator
Assuming an unobstructed path, we can cast a ray from $\mathbf{x}$ along $\omega_i$ to determine the next intersection point $p_{S}(\mathbf{x}, \omega_{i})$. The radiance is conserved along the ray path, therefore it should be the case:
$$
L_{i}(\mathbf{x}, \omega_{i}) = L_{o}(p_{S}(\mathbf{x}, \omega_{i}), \ p_{\Omega}(\mathbf{x}, w_{i}))
$$
It can also be illustrated as:

![[reparameterization.tex|460]]

By definition of the rendering equation, $L_{o}(p_{S}(\mathbf{x}, \omega_{i}), \ p_{\Omega}(\mathbf{x}, w_{i}))$ is represented by another integral that has the same term. Therefore, it is analytically very hard to solve this entire problem (might be impossible lowkey). 

This reparameterization of the radiance field can also be represented as an operator $\mathbf{G}: \mathcal{H} \to \mathcal{H}$ as:
$$
L_{i}(\mathbf{x}, \omega_{i}) = (\mathbf{G}L_{o})(\mathbf{x}, \omega_{i}) =  L_{o}(p_{S}(\mathbf{x}, \omega_{i}), \ p_{\Omega}(\mathbf{x}, w_{i}))
$$
###### Reflectance Operator
Recall the reflectance equation we derived in the BRDF section:
$$
L_{r}(\mathbf{x}, \omega_{o}) = \int_{S^2}f(\mathbf{x}, \omega_{o}, \omega_{i}) \ L_{i}(\mathbf{x}, \omega_{i})\  |\cos \theta_{i}| \ d \omega_{i}
$$
This equation defines the integral operator $\mathbf{K} : \mathcal{H} \to \mathcal{H}$ which maps an incident radiance field ($L_i$) to an exitent radiance field ($L_{o}$) as:
$$
L_{r} = \mathbf{K}L_{i}, \ \ \text{where } (\mathbf{K} L_{i})(\mathbf{x}, \omega_{o}) = \int_{S^2}  L_{i}(\mathbf{x},\omega_{i}) \ f(\mathbf{x}, \omega_{o}, \omega_{i}) \ |\cos \theta_{i}| \ d \omega_{i}
$$
Therefore, this integral operator $\mathbf{K}$ is also called the reflectance operator in the case of rendering. Also, the BRDF becomes the kernel of integration.

Also note that $L_i$ is another exitant radience $L_o$ of another point with another direction by the reparameterization operator, thus we have:
$$
L_{r} = \mathbf{K} \mathbf{G}L_{o}
$$
###### Transport Operator
The light transport operator $\mathbf{T}$ combines the reparameterization operator $\mathbf{G}$ and reflectance operator $\mathbf{K}$ as:
$$
(\mathbf{T}L_{o})(\mathbf{x}, \omega_{o}) = \int_{S^2} \big[(\mathbf{G}L_{o})(\mathbf{x}, \omega_{i}) \big] \ f(\mathbf{x}, \omega_{i}, \omega_{o}) \ | \cos \theta_{i} | \ d \omega_{i}
$$
We can then use the reflectance operator $\mathbf{K}$ to further represent it as:
$$
(\mathbf{T}L_{o})(\mathbf{x}, \omega_{o}) = (\mathbf{K} (\mathbf{G} L_{o}))(\mathbf{x}, \omega_{o})
$$
> **Note**: I was confused by the fact that how 2 $L_o$'s appear on both sides even though they are $L_o$'s of different points. The answer lies in the $\mathbf{G}$ operator, as we still give the same point $\mathbf{x}$ and angle $\omega_o$ as the LHS to the operators $\mathbf{K}$ and $\mathbf{G}$, and $\mathbf{G}$ handles the transformation of to the actual point $y$ and angle $\omega'$. Especially below, when we write $L_o$ to both sides of the equation, the 2 $L_{o}$'s are the same function and they really take the same parameters $(\mathbf{x}, \omega_{o})$, as because when expanded into usual form, the $\mathbf{G}$ operator converts that $L_o(\mathbf{x}, \omega_{i})$ (even though the input is $\omega_{o}$, now this time $\mathbf{K}$ produces the $(\mathbf{G}L_{o})(\mathbf{x}, \omega_{i})$ term) into the correct $L_i(\mathbf{x}, \omega_{i})$ term we see in the expanded rendering equation.

Therefore $\mathbf{T} : \mathcal{H} \to \mathcal{H}$  transports a radiance field in one bounce and is represented generally as:
$$
L_{r} = \mathbf{T}L_{o} = \mathbf{KG}L_{o}
$$
We can then present the operator form of the rendering equation as:
$$
\begin{align*}
L_{o} &= E + L_{r} \\ &= E +\mathbf{T}L_{o} \\
 &= E + \mathbf{K} \mathbf{G} L_{o}
\end{align*}
$$
where $E$ is the statically emitted radiance field.

## Analysis & Convergence of Rendering Equation
This operator form is a recursive equation, which can be written explicitly as:
$$
\begin{align*}
L_{o} &= E+\mathbf{K}\mathbf{G}L_{o} \\
&= E + \mathbf{K} \mathbf{G} (E + \mathbf{K} \mathbf{G} L_{o})\\
&= E + \mathbf{K} \mathbf{G} (E + \mathbf{K} \mathbf{G} (E+\mathbf{K}\mathbf{G}L_{o}))\\
&= \dots \\
&= E +\mathbf{KG}E + (\mathbf{KG})^2E + \dots
\end{align*}
$$
In summation form:
$$
L_{o} = \sum_{k=0}^\infty (\mathbf{KG})^k E
$$
This is a **Neumann series** representation of $(I - \mathbf{KG})^{-1}$ where $I$ is the identity operator. Of course, the suffiicient condition for convergence is that $||\mathbf{KG}|| < 1$. We can now show that this series converges to a unique solution.

> Convergence property of the rendering equation is critical as it ensures that iterative solvers (such as path tracing) converge rather than infinitely looping and producing a garbage result.

To show that $|| \mathbf{KG} || < 1$, we can use the submultiplicative property of the defined norm to show $||\mathbf{T}|| = ||\mathbf{KG}|| \leq  ||\mathbf{K}||\  ||\mathbf{G}|| < 1$. It is easy to reason about the reflectance operator. Real materials do not really generate light upon reflection, and no real world material can reflect 100% of the incident light as the material absorbs the wavelengths. Therefore, the output radiance at a bounce cannot exceed the maximum incoming radiance. Therefore, $||\mathbf{K}|| < 1$. 

For the reparameterization operator, we have 2 cases:
1. Ray hits a surface: we have assumed that in unobstructed ray paths, radiance is conserved.
2. Ray misses all surfaces and goes to open space: In this case $\mathbf{G}$ simply returns 0.

Therefore, we have $||\mathbf{G}L|| \leq ||L||$ so $||\mathbf{G}|| \leq 1$.

Therefore, we have $|| \mathbf{K} || \ ||\mathbf{G}|| < 1 \implies ||\mathbf{KG}|| < 1$. This actually makes the transport operator $\mathbf{T}$ a **contraction mapping**.

This proves that the Neumann series representation converges to $(I-\mathbf{KG})^{-1}$, hence:
$$
L_{o} = (I-\mathbf{KG})^{-1}E
$$
## Conclusion
We have shown that the rendering equation is well-posed, and a unique, physically valid steady-state radiance $L$ exists for any static emission field $E$, which $L$ is continuously dependent upon.

However, in computer graphics we simply can't use this inverted form due to $\mathbf{KG}$ being an infinite dimensional integral operator over the scene which can't be inverted using for exampe Gaussian elimination.

However, our analysis shows that the steady state radiance can be iteratively solved using the infinite series expansion and that higher order terms eventually vanish to 0, providing a valid point to stop the computation.




