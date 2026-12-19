
For integrals that are too complex to solve analytically, we can approximate them using Monte Carlo methods by using randomness.

Monte Carlo integration turns any integral into an expected value. We can represent an integral by an expectation by choosing a probability distribution $p(x)$ that is positive wherever $f(x) \neq 0$ and then represent the integral as:
$$
\int_{a}^b f(x) \ dx = \int_{a}^b \frac{f(x)}{p(x)}p(x) \ dx = \mathbb{E}_{X \sim p} \left[ \frac{f(X)}{p(X)} \right]
$$
via the law of the unconscious statistician.

We can then estimate the expectation using Weak Law of Large Numbers by drawing sufficiently large $N$ random samples $X_1, X_2, ..., X_N$ from $p(x)$ and:
$$
\int f(x) \ dx \approx Q_{n} \equiv \frac{1}{N} \sum_{i=0}^N \frac{f(X_{i})}{p(X_{i})}
$$
In this case, $Q_n$ is the estimator for the integral.

> Weak law of large numbers state that for i.i.d random variables $X_1, X_2, ..., X_N$ with finite expected value $\mathbb{E}[X_{i}] = \mu$, the sample mean $\bar{X_{n}}$ converges in proability to $\mu$. This is represented as: 
> $$
> \lim_{ n \to \infty } \Pr(|\bar{X_{n}} - \mu| \geq \epsilon) = 0
> $$

### Monte Carlo Importance Sampling

Any valid $p(x)$ can give valid answer for the integral as long as we have sufficient samples. In practice there are only limited amount of samples and therefore a bad $p(x)$ can result in high variance.

**Importance sampling** is choosing a better PDF $p(x)$ that puts more samples where $f(x)$ is large.

> Regions where $f(x)$ is large are the "important" regions. For example for a light bounce and image estimation problem, we can choose a uniform distribution for the light paths in a dark room with a really tiny point light. In this setting, majority of the sampled paths will not hit the tiny point light and contribute 0 to the final rendered image, whereas only a very small sampled bounces will end up reaching the point light and contribute. In this case, the chosen uniform pdf is a bad one. The "important" region in this case is towards the point light, hence we would like a better pdf $p(x)$ that has more samples towards the light.

<div class="ifig" data-fig="mc-estimator"></div>


#### Importance Sampling in Monte Carlo Differentiable Rendering
This focuses on reducing gradient variance by allocating samples proportional to the derivatives of light transport rather than just the primal radiance.

In the forward rendering phase (primal trace), light pathes are sampled proportionally to  $f(x)$, making $p(x) \sim c \cdot f(x)$. However, in differentiable rendering, we estimate the derivative with respect to scene parameters to have the following:
$$
\frac{\partial I_{j}(\pi)}{\partial \pi} = \int_{\mathcal{P}} \frac{\partial f_{j}(\mathbf{x}, \pi)}{\partial \pi} \ \text{d} \mathbf{x}
$$
Using the Monte Carlo method, we can estimate this integral as:
$$
\frac{\partial I_{j}(\pi)}{\partial \pi} \approx \frac{1}{N} \sum_{i=1}^N \frac{\partial_{\pi} f_{j} (x_{i}, \pi)}{p(x_{i})}
$$
##### The Problem
Here, if we were to just use standard samplers that were designed to render images (ie esimate $\int f$) to estimate the integral, there would be undersampling of high-gradient regions due to $\partial_{\pi} f_j$ frequently peaking where $f$ is rapidly changing, for example near specular highlights:
![[Pasted image 20261219140834.png]]
This is because standard samplers deliberately send samples to bright paths as $p(\mathbf{X}) \approx f$ is a good pdf selection to have low variance (thus low error) for the integral. Reusing those samples for $\int \partial_{\pi} f$ is a mismatch, though. The gradient mostly comes from where the brightness changes quickly, which is about near specular highlights. Therefore, using samplers built for forward rendering undersample for points important to $\partial_{\pi} f$.

> As an example, forward samplers would pick the center of specular highlights more often, as $f$ is the largest there thus $p(\mathbf{X})$ would sample more samples from the center. However, right at the center (or very towards the center), the gradient $\partial_{\pi} f$ is very low and rarely changes. Therefore, using forward samplers would sample from points where there is almost nothing to learn about the gradient as it is close to 0, and would severely undersample from points near the specular highlight which has the highest gradient values but relatively low $f$ values.

##### Using Importance Sampling
Instead of sampling proportional to $f$, we can use samplers that sample proportional to $|\partial_{\pi} f|$ which would concentrate the sampled light paths along the edges of speculer highlights, where $|\partial_{\pi} f|$ is highest.

<div class="ifig" data-fig="gradient-sampling"></div>


### Inverse Transform Sampling
The problem with Monte Carlo methods is that it relies also on randomness, and computers can only generate random numbers from **uniform distributions** where $u \in [0,1)$. However, we want to sample random light paths (ie bounce directions) from BRDF distributions with various interesting material properties which follow a pdf $p(x)$.

Obviously, $p(x)$ doesn't have to follow a uniform distribution. To let random number generators sample $p(x)$ accurate random values, we can use the **inverse transform sampling** technique. This is a trick to turn a uniform random number $u \in [0,1)$ into a sample $x$ from any target pdf $p(x)$. 

The trick starts with obtaining the cumulative distribution function (CDF) of the random variable $X$:
$$
F_{X}(x) = \int_{-\infty}^x p(x) \ dx
$$
$F_X(x)$ can be assumed to be a continuous and strictly increasing function.

The technique aims to see if a strictly monotone transformation $T:[0,1] \to \mathbb{R}$ with $T(U) \overset{d}= X$ can be found when $U$ is uniform on $[0,1)$.

With the CDF of $X$, we have:
$$
F_{X}(x) = \Pr(X \leq x)
$$
We can define a new random variable $T := F_{X}^{-1}(U)$ where $U \sim \text{Uniform}(0,1)$. We have the following by definition of its CDF:
$$
F_{T}(x) = \Pr(T \leq x) = \Pr (F_{X}^{-1}(U) \leq x)
$$
Assuming that $F_X$ is strictly increasing, we can apply $F_X$ to both sides of the inequality as it preserves $\leq$:
$$
F_{T}(x) = \Pr(F_{X}(F_{X}^{-1}(U)) \leq F_{X}(x)) = \Pr(U \leq F_{X}(x))
$$
As $U$ is uniform on $[0,1)$, $\Pr(U \leq p)=p$ thus:
$$
F_{T}(x) = F_{X}(x), \ \ \forall x \in \mathbb{R}
$$
Since $T$ and $X$ have the same exact CDF, they also have the exact same probability distribution, such that $T \overset{\Delta}{=} X$. Therefore, we have established the fact that:
$$
T(u) = F_{X}^{-1}(u), \ \ u \in [0,1)
$$
Therefore, by generating a uniformly sampled random value $u$, we can obtain a sample from $T$, which is from $F_X^{-1}(u)$, which will have the same distribution as the random variable $X$ and that sample will be distributed according to $F_X$.

<div class="ifig" data-fig="inverse-transform"></div>





