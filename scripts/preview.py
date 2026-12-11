import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import LineCollection
from matplotlib.lines import Line2D
from matplotlib.patches import Patch
from matplotlib.ticker import MaxNLocator, FuncFormatter
import numpy as np
from rasterio.transform import array_bounds
from utils import DEG, hillshade
from vectors import classify, contour_records

COLORS = ["#38839a","#d4b874","#ad6552"]


def draw(path,z,tr,global_map,limits,backdrop=None,zone_path=None):
    west,south,east,north = np.array(array_bounds(*z.shape,tr))/DEG
    bounds = [west,east,south,north]
    fig,ax = plt.subplots(figsize=(12,6.7) if global_map else (8.2,7.1))
    fig.patch.set_facecolor("#faf8f2")
    ax.set_facecolor("#e6e1d7")
    if backdrop is not None:
        lo,hi=np.nanpercentile(backdrop,[2,98])
        ax.imshow(np.ma.masked_invalid(backdrop),extent=bounds,cmap="gray",vmin=lo,vmax=hi)
    shade=np.ma.masked_equal(hillshade(z,tr),0)
    if global_map:
        from matplotlib.colors import LinearSegmentedColormap
        palette=LinearSegmentedColormap.from_list("mars_relief",["#355467","#719496","#c6c4a3","#d5a778","#b47653","#f2dbbc"])
        relief=ax.imshow(z/1000,extent=bounds,cmap=palette,vmin=-8,vmax=12)
        fig.colorbar(relief,ax=ax,fraction=.025,pad=.025,extend="max",label="Elevation above areoid (km)")
    ax.imshow(shade,extent=bounds,cmap="gray",vmin=125 if global_map else 85,vmax=225,
              alpha=.33 if global_map else .85)
    classes=classify(z,limits)
    if not global_map:
        from matplotlib.colors import ListedColormap
        import fiona
        from rasterio.features import rasterize
        codes={"lowland":1,"transition":2,"highland":3}
        with fiona.open(zone_path) as src:
            classes=rasterize(((f.geometry,codes[f.properties["zone"]]) for f in src),
                              out_shape=z.shape,transform=tr,fill=0,dtype="uint8")
        ax.imshow(np.ma.masked_equal(classes,0),extent=bounds,cmap=ListedColormap(COLORS),vmin=.5,vmax=3.5,alpha=.38)
    interval=1000 if global_map else 50
    lines=[[],[]]
    for geom,attrs in contour_records(z,tr,interval):
        lines[attrs["is_index"]].append(np.asarray(geom.coords)/DEG)
    for i, group in enumerate(lines):
        ax.add_collection(LineCollection(group,colors="#232922",linewidths=(.21,.65)[i],alpha=(.45,.8)[i]))
    ax.set_xlim(west,east)
    ax.set_ylim(south,north)
    ax.set_xlabel("East longitude")
    ax.set_ylabel("Planetocentric latitude")
    ax.xaxis.set_major_formatter(FuncFormatter(lambda x,_:f"{x:g}°"))
    ax.yaxis.set_major_formatter(FuncFormatter(lambda y,_:f"{y:g}°"))
    ax.xaxis.set_major_locator(MaxNLocator(7))
    ax.yaxis.set_major_locator(MaxNLocator(6))
    ax.annotate("N",xy=(.955,.91),xytext=(.955,.80),xycoords="axes fraction",ha="center",
                color="white",weight="bold",arrowprops=dict(arrowstyle="-|>",color="white",lw=1.8),
                bbox=dict(facecolor="#343b39",edgecolor="none",pad=2))
    km=2000 if global_map else 5
    lat=0 if global_map else (north+south)/2
    dx=km*1000/(DEG*np.cos(np.deg2rad(lat)))
    x0=west+.04*(east-west)
    y0=south+.06*(north-south)
    ax.plot([x0,x0+dx],[y0,y0],color="white",lw=4,solid_capstyle="butt")
    ax.plot([x0,x0+dx],[y0,y0],color="#212824",lw=1.8,solid_capstyle="butt")
    ax.text(x0,y0+.014*(north-south),f"{km:,} km at {lat:.1f}°",fontsize=8,
            bbox=dict(facecolor="white",edgecolor="none",alpha=.85,pad=2))
    legend=[Line2D([],[],color="#333",lw=.7,label=f"{interval:,} m contours"),
            Line2D([],[],color="#333",lw=1.8,label=f"{5*interval:,} m index")]
    if not global_map:
        legend.extend(Patch(facecolor=COLORS[k-1],label=["Lowland","Transition","Highland"][k-1])
                      for k in (1,2,3) if np.any(classes==k))
    ax.legend(handles=legend,loc="upper left",fontsize=8,framealpha=.95)
    if global_map:
        for lon,lat,label in [(77.43,18.47,"Jezero"),(226.2,18.65,"Olympus Mons"),(70.5,-42.4,"Hellas Planitia")]:
            ax.plot(lon,lat,"o",ms=3,color="#1e292b",mec="white",mew=.5)
            ax.annotate(label,(lon,lat),xytext=(4,5),textcoords="offset points",fontsize=8,
                        bbox=dict(facecolor="#faf8f2",edgecolor="none",alpha=.85,pad=1.4))
    ax.set_title("Mars  |  Global topography" if global_map else "Jezero  |  Landing-site topography",
                 loc="left",fontsize=18,pad=12)
    fig.text(.5,.025,("NASA MGS / MOLA  ·  USGS" if global_map else "HiRISE / USGS  ·  CTX: NASA/JPL/MSSS/The Murray Lab  ·  MOLA terrain zones")+
             "\nMars sphere, equidistant cylindrical  ·  Heights above MOLA areoid",
             ha="center",fontsize=8)
    fig.tight_layout(rect=[0,.055,1,1])
    fig.savefig(path,dpi=140)
    plt.close(fig)
